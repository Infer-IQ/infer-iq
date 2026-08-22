import styles from "@/src/game/ui/game-room.module.css";

export default function RoomLoading() {
  return (
    <main className={styles.pageShell}>
      <div className={styles.loadingState} role="status">
        <span className={styles.loadingPulse} aria-hidden="true" />
        Preparing room…
      </div>
    </main>
  );
}
