"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useRoomNavigationPhase } from "@/src/navigation/app-shell";

import type { GameRoomSnapshot } from "../api/contracts.ts";
import { loadRoom, postRoomAction } from "./game-api";
import styles from "./game-room.module.css";
import { LobbyView } from "./lobby-view";
import { MatchView } from "./match-view";

const IS_DEVELOPMENT = process.env.NODE_ENV === "development";
const SIMULATED_PLAYER_NAMES = ["Player Two", "Player Three"] as const;

interface RoomClientProps {
  roomId: string;
}

export function RoomClient({ roomId }: RoomClientProps) {
  const [snapshot, setSnapshot] = useState<GameRoomSnapshot | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>("load-room");
  const [error, setError] = useState<string | null>(null);
  const navigationPhase = snapshot?.match?.currentPhase ?? "lobby";
  const navigationResolved = snapshot !== null || busyAction !== "load-room";

  useRoomNavigationPhase(roomId, navigationPhase, navigationResolved);

  useEffect(() => {
    let isActive = true;

    loadRoom(roomId)
      .then((loadedSnapshot) => {
        if (isActive) {
          setSnapshot(loadedSnapshot);
          setBusyAction(null);
        }
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(caughtError instanceof Error ? caughtError.message : "Room loading failed.");
          setBusyAction(null);
        }
      });

    return () => {
      isActive = false;
    };
  }, [roomId]);

  const pollingViewerId = snapshot?.viewerPlayerId;
  const pollingClueRound = snapshot?.match?.currentClueRound?.round;
  const pollingClueStatus = snapshot?.match?.currentClueRound?.status;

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
            setSnapshot(loadedSnapshot);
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

  const performAction = async (
    actionName: string,
    action: () => Promise<GameRoomSnapshot>,
  ) => {
    setBusyAction(actionName);
    setError(null);

    try {
      setSnapshot(await action());
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "The action failed.");
    } finally {
      setBusyAction(null);
    }
  };

  if (!snapshot && busyAction === "load-room") {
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
        <p>{error}</p>
        <Link className={styles.secondaryButton} href="/play">Create another room</Link>
      </section>
    );
  }

  const viewerPlayerId = snapshot.viewerPlayerId;
  const roomPath = `/api/game/rooms/${encodeURIComponent(roomId)}`;

  const addPlayer = () => {
    const nextName = SIMULATED_PLAYER_NAMES[snapshot.room.players.length - 1];

    if (!nextName) {
      return;
    }

    void performAction("add-player", () => postRoomAction(`${roomPath}/players`, {
      displayName: nextName,
      viewerPlayerId,
    }));
  };

  const toggleReady = (playerId: string, ready: boolean) => {
    void performAction(`ready-${playerId}`, () => postRoomAction(
      `${roomPath}/players/${encodeURIComponent(playerId)}/ready`,
      { ready, viewerPlayerId },
    ));
  };

  const startMatch = () => {
    void performAction("start-match", () => postRoomAction(`${roomPath}/start`, {
      actorPlayerId: snapshot.room.hostPlayerId,
      viewerPlayerId,
    }));
  };

  const changeViewer = (playerId: string) => {
    void performAction("change-viewer", () => loadRoom(roomId, playerId));
  };

  const nextPhase = () => {
    void performAction("next-phase", () => postRoomAction(`${roomPath}/phase`, {
      actorPlayerId: snapshot.room.hostPlayerId,
      viewerPlayerId,
    }));
  };

  const confirmClue = (clueId: string) => {
    void performAction("confirm-clue", () => postRoomAction(`${roomPath}/clues/confirm`, {
      actorPlayerId: viewerPlayerId,
      viewerPlayerId,
      clueId,
    }));
  };

  const resolveTimeout = () => {
    void performAction("resolve-timeout", () => postRoomAction(`${roomPath}/clues/resolve`, {
      actorPlayerId: snapshot.room.hostPlayerId,
      viewerPlayerId,
    }));
  };

  const resetMatch = () => {
    void performAction("reset-match", () => postRoomAction(`${roomPath}/reset`, {
      actorPlayerId: snapshot.room.hostPlayerId,
      viewerPlayerId,
    }));
  };

  return (
    <>
      <p className={styles.errorBanner} role="alert" aria-live="polite">
        {error}
      </p>

      {snapshot.match ? (
        <MatchView
          roomPlayers={snapshot.room.players}
          match={snapshot.match}
          debug={snapshot.debug}
          isDevelopment={IS_DEVELOPMENT}
          busyAction={busyAction}
          onChangeViewer={changeViewer}
          onConfirmClue={confirmClue}
          onNextPhase={nextPhase}
          onResetMatch={resetMatch}
          onResolveTimeout={resolveTimeout}
        />
      ) : (
        <LobbyView
          room={snapshot.room}
          isDevelopment={IS_DEVELOPMENT}
          busyAction={busyAction}
          onAddPlayer={addPlayer}
          onStartMatch={startMatch}
          onToggleReady={toggleReady}
        />
      )}
    </>
  );
}
