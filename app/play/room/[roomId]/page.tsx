import type { Metadata } from "next";

import { RoomClient } from "@/src/game/ui/room-client";
import styles from "@/src/game/ui/game-room.module.css";

export const metadata: Metadata = {
  title: "Game Room — Infer-IQ",
  description: "Infer-IQ prototype game room.",
};

interface RoomPageProps {
  params: Promise<{ roomId: string }>;
}

export default async function RoomPage({ params }: RoomPageProps) {
  const { roomId } = await params;

  return (
    <main className={styles.pageShell}>
      <RoomClient roomId={roomId} />
    </main>
  );
}
