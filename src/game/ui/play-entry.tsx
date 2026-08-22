"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { usePrepareRoomNavigation } from "@/src/navigation/app-shell";

import { createPrototypeRoom } from "./game-api";
import styles from "./game-room.module.css";

const PROTOTYPE_HOST_NAME = "Joseph";

export function PlayEntry() {
  const router = useRouter();
  const prepareRoomNavigation = usePrepareRoomNavigation();
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createRoom = async () => {
    setIsCreating(true);
    setError(null);

    try {
      const snapshot = await createPrototypeRoom(PROTOTYPE_HOST_NAME);
      prepareRoomNavigation(snapshot.room.id);
      router.push(`/play/room/${snapshot.room.id}`);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "Room creation failed.");
      setIsCreating(false);
    }
  };

  return (
    <section className={styles.entryPanel} aria-labelledby="play-title">
      <p className={styles.eyebrow}>Game room foundation</p>
      <h1 id="play-title">Read the room.</h1>
      <p className={styles.intro}>
        Create a three-player Football room and enter a bounded field of
        possible clubs.
      </p>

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
          disabled={isCreating}
          onClick={createRoom}
          type="button"
        >
          {isCreating ? "Creating Room…" : "Create Room"}
        </button>
        <span>Prototype host / {PROTOTYPE_HOST_NAME}</span>
      </div>

      <p className={styles.errorMessage} role="alert" aria-live="polite">
        {error}
      </p>
    </section>
  );
}
