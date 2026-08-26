"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  usePrepareRoomNavigation,
  useRoomNavigationPhase,
} from "@/src/navigation/app-shell";

import type { GameRoomSnapshot } from "../api/contracts.ts";
import { getCurrentClueRound } from "../engine/clue-round.ts";
import {
  advancePracticePlaceholder,
  confirmPracticeBotClue,
  confirmPracticeHumanClue,
  getPracticeRoomSnapshot,
  startPracticeMatchSession,
  synchronizePracticeMatchSession,
  type PracticeMatchSession,
} from "../engine/practice-match.ts";
import { loadRoom, postRoomAction } from "./game-api";
import styles from "./game-room.module.css";
import { LobbyView } from "./lobby-view";
import { MatchView } from "./match-view";
import { PracticeBotScheduler } from "./practice-bot-scheduler";
import {
  clearPracticeSession,
  createBrowserPracticeMatchId,
  createBrowserPracticeSession,
  loadPracticeSession,
  savePracticeSession,
} from "./practice-session-storage";

const IS_DEVELOPMENT = process.env.NODE_ENV === "development";
const SIMULATED_PLAYER_NAMES = ["Player Two", "Player Three"] as const;
const PROTOTYPE_HOST_NAME = "Joseph";

type RoomSourceState =
  | Readonly<{ kind: "loading" }>
  | Readonly<{ kind: "practice"; session: PracticeMatchSession }>
  | Readonly<{ kind: "api"; snapshot: GameRoomSnapshot }>
  | Readonly<{ kind: "missing"; message: string }>;

interface RoomClientProps {
  roomId: string;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function RoomClient({ roomId }: RoomClientProps) {
  const router = useRouter();
  const prepareRoomNavigation = usePrepareRoomNavigation();
  const [roomSource, setRoomSource] = useState<RoomSourceState>({ kind: "loading" });
  const [busyAction, setBusyAction] = useState<string | null>("load-room");
  const [error, setError] = useState<string | null>(null);
  const practiceSessionRef = useRef<PracticeMatchSession | null>(null);
  const botSchedulerRef = useRef<PracticeBotScheduler | null>(null);

  if (botSchedulerRef.current === null) {
    botSchedulerRef.current = new PracticeBotScheduler();
  }

  const snapshot = roomSource.kind === "practice"
    ? getPracticeRoomSnapshot(roomSource.session)
    : roomSource.kind === "api"
      ? roomSource.snapshot
      : null;
  const navigationPhase = snapshot?.match?.currentPhase ?? "lobby";
  const navigationResolved = roomSource.kind !== "loading";

  useRoomNavigationPhase(roomId, navigationPhase, navigationResolved);

  const commitPracticeSession = useCallback((session: PracticeMatchSession) => {
    savePracticeSession(session);
    practiceSessionRef.current = session;
    setRoomSource({ kind: "practice", session });
  }, []);

  const updatePracticeSession = useCallback((
    update: (session: PracticeMatchSession) => PracticeMatchSession,
  ) => {
    const current = practiceSessionRef.current;

    if (!current) {
      return;
    }

    try {
      const next = update(current);

      if (next !== current) {
        commitPracticeSession(next);
      }
    } catch (caughtError) {
      setError(errorMessage(caughtError, "The Practice Match action failed."));
    }
  }, [commitPracticeSession]);

  useEffect(() => {
    let isActive = true;
    setRoomSource({ kind: "loading" });
    setBusyAction("load-room");
    setError(null);
    practiceSessionRef.current = null;

    const storedPractice = loadPracticeSession(roomId);

    if (storedPractice.status === "active") {
      try {
        const synchronized = synchronizePracticeMatchSession(
          storedPractice.session,
          new Date().toISOString(),
        );
        savePracticeSession(synchronized);
        practiceSessionRef.current = synchronized;
        setRoomSource({ kind: "practice", session: synchronized });
        setBusyAction(null);
      } catch (caughtError) {
        clearPracticeSession(roomId);
        setError(errorMessage(caughtError, "Practice session recovery failed."));
        router.replace("/play?notice=practice-session-ended");
      }
      return () => {
        isActive = false;
      };
    }

    if (!IS_DEVELOPMENT) {
      setRoomSource({
        kind: "missing",
        message: "Practice session ended. Start a new match.",
      });
      setBusyAction(null);
      router.replace("/play?notice=practice-session-ended");
      return () => {
        isActive = false;
      };
    }

    loadRoom(roomId)
      .then((loadedSnapshot) => {
        if (isActive) {
          setRoomSource({ kind: "api", snapshot: loadedSnapshot });
          setBusyAction(null);
        }
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          const message = errorMessage(caughtError, "Room loading failed.");
          setError(message);
          setRoomSource({ kind: "missing", message });
          setBusyAction(null);
        }
      });

    return () => {
      isActive = false;
    };
  }, [roomId, router]);

  useEffect(() => () => {
    botSchedulerRef.current?.cancelAll();
  }, [roomId]);

  const apiSnapshot = roomSource.kind === "api" ? roomSource.snapshot : null;
  const pollingViewerId = apiSnapshot?.viewerPlayerId;
  const pollingClueRound = apiSnapshot?.match?.currentClueRound?.round;
  const pollingClueStatus = apiSnapshot?.match?.currentClueRound?.status;

  useEffect(() => {
    if (
      !pollingViewerId
      || !pollingClueRound
      || pollingClueStatus === "complete"
      || busyAction !== null
    ) {
      return;
    }

    let isActive = true;
    const interval = window.setInterval(() => {
      loadRoom(roomId, pollingViewerId)
        .then((loadedSnapshot) => {
          if (isActive) {
            setRoomSource({ kind: "api", snapshot: loadedSnapshot });
          }
        })
        .catch(() => {
          // The next user action or poll will retry; avoid replacing useful UI.
        });
    }, 2_000);

    return () => {
      isActive = false;
      window.clearInterval(interval);
    };
  }, [busyAction, pollingClueRound, pollingClueStatus, pollingViewerId, roomId]);

  const practiceMatchId = roomSource.kind === "practice"
    ? roomSource.session.match?.id
    : undefined;

  useEffect(() => {
    if (!practiceMatchId) {
      return;
    }

    const synchronize = () => {
      updatePracticeSession((session) => synchronizePracticeMatchSession(
        session,
        new Date().toISOString(),
      ));
    };
    const interval = window.setInterval(synchronize, 500);

    return () => window.clearInterval(interval);
  }, [practiceMatchId, updatePracticeSession]);

  useEffect(() => {
    const practiceSession = roomSource.kind === "practice" ? roomSource.session : null;
    const scheduler = botSchedulerRef.current;

    if (!scheduler) {
      return;
    }

    scheduler.synchronize(
      practiceSession?.match ?? null,
      Date.now(),
      (botPlayerId) => {
        updatePracticeSession((session) => {
          const confirmedAt = new Date().toISOString();
          const synchronized = synchronizePracticeMatchSession(session, confirmedAt);
          const match = synchronized.match;
          const clueRound = match ? getCurrentClueRound(match) : null;
          const selection = clueRound?.players.find((candidate) => (
            candidate.playerId === botPlayerId
          ));

          if (!match || clueRound?.status !== "selecting" || selection?.lockedClueId) {
            return synchronized;
          }

          const bot = match.players.find((player) => player.id === botPlayerId);

          if (!bot || bot.playerType !== "bot") {
            return synchronized;
          }

          return confirmPracticeBotClue(
            synchronized,
            botPlayerId,
            confirmedAt,
            bot.seat + clueRound.round,
          );
        });
      },
    );
  }, [roomSource, updatePracticeSession]);

  const performApiAction = async (
    actionName: string,
    action: () => Promise<GameRoomSnapshot>,
  ) => {
    setBusyAction(actionName);
    setError(null);

    try {
      setRoomSource({ kind: "api", snapshot: await action() });
    } catch (caughtError) {
      setError(errorMessage(caughtError, "The action failed."));
    } finally {
      setBusyAction(null);
    }
  };

  if (!snapshot && roomSource.kind === "loading") {
    return (
      <div className={styles.loadingState} role="status">
        <span className={styles.loadingPulse} aria-hidden="true" />
        Preparing room…
      </div>
    );
  }

  if (!snapshot) {
    return (
      <section className={styles.missingRoom}>
        <p className={styles.eyebrow}>Room unavailable</p>
        <h1>This room could not be found.</h1>
        <p>{roomSource.kind === "missing" ? roomSource.message : error}</p>
        <Link className={styles.secondaryButton} href="/play">Start another match</Link>
      </section>
    );
  }

  const viewerPlayerId = snapshot.viewerPlayerId;
  const roomPath = `/api/game/rooms/${encodeURIComponent(roomId)}`;
  const isPractice = roomSource.kind === "practice";

  const addPlayer = () => {
    const nextName = SIMULATED_PLAYER_NAMES[snapshot.room.players.length - 1];

    if (!nextName || isPractice) {
      return;
    }

    void performApiAction("add-player", () => postRoomAction(`${roomPath}/players`, {
      displayName: nextName,
      viewerPlayerId,
    }));
  };

  const toggleReady = (playerId: string, ready: boolean) => {
    if (isPractice) {
      return;
    }

    void performApiAction(`ready-${playerId}`, () => postRoomAction(
      `${roomPath}/players/${encodeURIComponent(playerId)}/ready`,
      { ready, viewerPlayerId },
    ));
  };

  const startMatch = () => {
    if (isPractice) {
      setBusyAction("start-match");
      setError(null);
      updatePracticeSession((session) => startPracticeMatchSession(session, {
        matchId: createBrowserPracticeMatchId(),
        startedAt: new Date().toISOString(),
      }));
      setBusyAction(null);
      return;
    }

    void performApiAction("start-match", () => postRoomAction(`${roomPath}/start`, {
      actorPlayerId: snapshot.room.hostPlayerId,
      viewerPlayerId,
    }));
  };

  const changeViewer = (playerId: string) => {
    if (!isPractice) {
      void performApiAction("change-viewer", () => loadRoom(roomId, playerId));
    }
  };

  const nextPhase = () => {
    if (!isPractice) {
      void performApiAction("next-phase", () => postRoomAction(`${roomPath}/phase`, {
        actorPlayerId: snapshot.room.hostPlayerId,
        viewerPlayerId,
      }));
    }
  };

  const confirmClue = (clueId: string) => {
    if (isPractice) {
      setBusyAction("confirm-clue");
      setError(null);
      updatePracticeSession((session) => {
        const confirmedAt = new Date().toISOString();
        const synchronized = synchronizePracticeMatchSession(session, confirmedAt);
        const clueRound = synchronized.match
          ? getCurrentClueRound(synchronized.match)
          : null;

        return clueRound?.status === "selecting"
          ? confirmPracticeHumanClue(synchronized, clueId, confirmedAt)
          : synchronized;
      });
      setBusyAction(null);
      return;
    }

    void performApiAction("confirm-clue", () => postRoomAction(`${roomPath}/clues/confirm`, {
      actorPlayerId: viewerPlayerId,
      viewerPlayerId,
      clueId,
    }));
  };

  const resolveTimeout = () => {
    if (!isPractice) {
      void performApiAction("resolve-timeout", () => postRoomAction(`${roomPath}/clues/resolve`, {
        actorPlayerId: snapshot.room.hostPlayerId,
        viewerPlayerId,
      }));
    }
  };

  const resetMatch = () => {
    if (!isPractice) {
      void performApiAction("reset-match", () => postRoomAction(`${roomPath}/reset`, {
        actorPlayerId: snapshot.room.hostPlayerId,
        viewerPlayerId,
      }));
    }
  };

  const advancePractice = () => {
    if (!isPractice) {
      return;
    }

    setBusyAction("continue-practice");
    setError(null);
    updatePracticeSession((session) => advancePracticePlaceholder(
      session,
      new Date().toISOString(),
    ));
    setBusyAction(null);
  };

  const leaveGame = () => {
    botSchedulerRef.current?.cancelAll();

    if (practiceSessionRef.current) {
      clearPracticeSession(practiceSessionRef.current.room.id);
      practiceSessionRef.current = null;
    }
  };

  const playAgain = () => {
    if (!isPractice) {
      return;
    }

    setBusyAction("play-again");
    setError(null);

    try {
      const previousRoomId = practiceSessionRef.current?.room.id;
      const nextSession = createBrowserPracticeSession(PROTOTYPE_HOST_NAME);
      botSchedulerRef.current?.cancelAll();

      if (previousRoomId) {
        clearPracticeSession(previousRoomId);
      }

      savePracticeSession(nextSession);
      practiceSessionRef.current = null;
      prepareRoomNavigation(nextSession.room.id);
      setRoomSource({ kind: "loading" });
      router.push(`/play/room/${nextSession.room.id}`);
    } catch (caughtError) {
      setError(errorMessage(caughtError, "A fresh Practice Match could not be created."));
      setBusyAction(null);
    }
  };

  return (
    <>
      <p className={styles.errorBanner} role="alert" aria-live="polite">
        {error}
      </p>

      {snapshot.match ? (
        <MatchView
          room={snapshot.room}
          match={snapshot.match}
          debug={snapshot.debug}
          isDevelopment={IS_DEVELOPMENT && snapshot.room.mode === "standard"}
          busyAction={busyAction}
          onAdvancePracticePhase={advancePractice}
          onChangeViewer={changeViewer}
          onConfirmClue={confirmClue}
          onLeaveGame={leaveGame}
          onNextPhase={nextPhase}
          onPlayAgain={playAgain}
          onResetMatch={resetMatch}
          onResolveTimeout={resolveTimeout}
        />
      ) : (
        <LobbyView
          room={snapshot.room}
          isDevelopment={IS_DEVELOPMENT && snapshot.room.mode === "standard"}
          busyAction={busyAction}
          onAddPlayer={addPlayer}
          onStartMatch={startMatch}
          onToggleReady={toggleReady}
        />
      )}
    </>
  );
}
