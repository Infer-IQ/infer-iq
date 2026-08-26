import type { Metadata } from "next";

import { PlayEntry } from "@/src/game/ui/play-entry";
import styles from "@/src/game/ui/game-room.module.css";

export const metadata: Metadata = {
  title: "Play — Infer-IQ",
  description: "Create a three-player Infer-IQ Football room.",
};

interface PlayPageProps {
  searchParams: Promise<{ notice?: string }>;
}

export default async function PlayPage({ searchParams }: PlayPageProps) {
  const { notice } = await searchParams;

  return (
    <main className={styles.pageShell}>
      <PlayEntry notice={notice === "practice-session-ended" ? notice : undefined} />
    </main>
  );
}
