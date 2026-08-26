"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { usePrepareRoomNavigation } from "@/src/navigation/app-shell";

import { createPrototypeRoom } from "./game-api";
import styles from "./game-room.module.css";
import {
  createBrowserPracticeSession,
  savePracticeSession,
} from "./practice-session-storage";

const PROTOTYPE_HOST_NAME = "Joseph";
const IS_DEVELOPMENT = process.env.NODE_ENV === "development";

interface PlayEntryProps {
  notice?: "practice-session-ended";
}

export function PlayEntry({ notice }: PlayEntryProps) {
  const router = useRouter();
  const prepareRoomNavigation = usePrepareRoomNavigation();
  const [creatingMode, setCreatingMode] = useState<"practice" | "debug" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const createPracticeRoom = () => {
    setCreatingMode("practice");
    setError(null);

    try {
      const session = createBrowserPracticeSession(PROTOTYPE_HOST_NAME);
      savePracticeSession(session);
      prepareRoomNavigation(session.room.id);
      router.push(`/play/room/${session.room.id}`);
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Practice Match creation failed.",
      );
      setCreatingMode(null);
    }
  };

  const createDebugRoom = async () => {
    setCreatingMode("debug");
    setError(null);

    try {
      const snapshot = await createPrototypeRoom(PROTOTYPE_HOST_NAME);
      prepareRoomNavigation(snapshot.room.id);
      router.push(`/play/room/${snapshot.room.id}`);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Room creation failed.");
      setCreatingMode(null);
    }
  };

  return (
    <section className={styles.entryPanel} aria-labelledby="play-title">
      <p className={styles.eyebrow}>Play / Practice</p>
      <h1 id="play-title">Read the room.</h1>
      <p className={styles.intro}>
        Play a three-player practice match against two simulated opponents.
      </p>

      {notice === "practice-session-ended" ? (
        <p className={styles.sessionNotice} role="status">
          Practice session ended. Start a new match.
        </p>
      ) : null}

      <dl className={styles.gameFacts}>
        <div>
          <dt>Category</dt>
          <dd>Football</dd>
        </div>
        <div>
          <dt>Card pool</dt>
          <dd>Football Clubs</dd>
        </div>
        <div>
          <dt>Room size</dt>
          <dd>3 Players</dd>
        </div>
      </dl>

      <div className={styles.entryAction}>
        <button
          className={styles.primaryButton}
          disabled={creatingMode !== null}
          onClick={createPracticeRoom}
          type="button"
        >
          {creatingMode === "practice" ? "Preparing Match…" : "Practice Match"}
        </button>
        <span>{PROTOTYPE_HOST_NAME} vs Atlas + Nova</span>
      </div>

      {IS_DEVELOPMENT ? (
        <button
          className={styles.secondaryButton}
          disabled={creatingMode !== null}
          onClick={() => void createDebugRoom()}
          type="button"
        >
          {creatingMode === "debug" ? "Creating…" : "Create development room"}
        </button>
      ) : null}

      <p className={styles.errorMessage} role="alert" aria-live="polite">
        {error}
      </p>
    </section>
  );
}
