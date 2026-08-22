import type { Metadata } from "next";

import { GameHeader } from "@/src/game/ui/game-header";
import { PlayEntry } from "@/src/game/ui/play-entry";
import styles from "@/src/game/ui/game-room.module.css";

export const metadata: Metadata = {
  title: "Play — Infer-IQ",
  description: "Create a three-player Infer-IQ Football room.",
};

export default function PlayPage() {
  return (
    <main className={styles.pageShell}>
      <GameHeader />
      <PlayEntry />
    </main>
  );
}
