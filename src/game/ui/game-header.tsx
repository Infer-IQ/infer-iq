import Link from "next/link";

import styles from "./game-room.module.css";

interface GameHeaderProps {
  roomId?: string;
}

export function GameHeader({ roomId }: GameHeaderProps) {
  return (
    <header className={styles.topbar}>
      <Link className={styles.brand} href="/" aria-label="Infer-IQ home">
        <span className={styles.brandMark} aria-hidden="true">IQ</span>
        <span>Infer-IQ</span>
      </Link>
      <div className={styles.headerMeta}>
        {roomId ? <span className={styles.roomId}>Room / {roomId}</span> : null}
        <span className={styles.prototypeTag}>Prototype / Milestone 1</span>
      </div>
    </header>
  );
}
