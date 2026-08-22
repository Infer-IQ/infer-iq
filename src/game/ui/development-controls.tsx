import type { DevelopmentDebugState } from "../api/contracts.ts";
import type { Player, PlayerMatchView } from "../domain/types.ts";
import styles from "./game-room.module.css";

interface ViewerSwitcherProps {
  players: readonly Player[];
  viewerPlayerId: string;
  busyAction: string | null;
  onChangeViewer: (playerId: string) => void;
}

export function ViewerSwitcher({
  players,
  viewerPlayerId,
  busyAction,
  onChangeViewer,
}: ViewerSwitcherProps) {
  return (
    <section className={styles.viewerSwitcher} aria-labelledby="viewer-title">
      <div>
        <p className={styles.eyebrow}>Development simulation</p>
        <h2 id="viewer-title">View room as</h2>
      </div>
      <div className={styles.viewerButtons}>
        {players.map((player) => (
          <button
            aria-pressed={viewerPlayerId === player.id}
            className={viewerPlayerId === player.id ? styles.viewerActive : styles.viewerButton}
            disabled={busyAction !== null}
            key={player.id}
            onClick={() => onChangeViewer(player.id)}
            type="button"
          >
            {player.displayName}
          </button>
        ))}
      </div>
    </section>
  );
}

interface DebugPanelProps {
  debug: DevelopmentDebugState;
  match: PlayerMatchView;
  busyAction: string | null;
  onNextPhase: () => void;
  onResetMatch: () => void;
}

export function DevelopmentDebugPanel({
  debug,
  match,
  busyAction,
  onNextPhase,
  onResetMatch,
}: DebugPanelProps) {
  return (
    <aside className={styles.debugPanel} aria-labelledby="debug-title">
      <div className={styles.debugHeader}>
        <div>
          <p className={styles.eyebrow}>Development only</p>
          <h2 id="debug-title">Authoritative state</h2>
        </div>
        <div className={styles.debugActions}>
          <button
            className={styles.smallButton}
            disabled={match.currentPhase === "results" || busyAction !== null}
            onClick={onNextPhase}
            type="button"
          >
            {busyAction === "next-phase" ? "Advancing…" : "Next Phase"}
          </button>
          <button
            className={styles.smallButton}
            disabled={busyAction !== null}
            onClick={onResetMatch}
            type="button"
          >
            {busyAction === "reset-match" ? "Resetting…" : "Reset Match"}
          </button>
        </div>
      </div>

      <dl className={styles.debugFacts}>
        <div><dt>Room ID</dt><dd>{debug.room.id}</dd></div>
        <div><dt>Match ID</dt><dd>{debug.match?.id ?? "None"}</dd></div>
        <div><dt>Phase</dt><dd>{debug.match?.currentPhase ?? "lobby"}</dd></div>
        <div><dt>Round</dt><dd>{debug.match?.currentRound ?? 0}</dd></div>
      </dl>

      <div className={styles.assignmentGrid}>
        {debug.assignments.map((assignment) => (
          <div key={assignment.playerId}>
            <span>{assignment.displayName}</span>
            <strong>{assignment.hiddenCardName}</strong>
            <code>{assignment.hiddenCardId}</code>
          </div>
        ))}
      </div>

      <details className={styles.rawState}>
        <summary>Room and match JSON</summary>
        <pre>{JSON.stringify({ room: debug.room, match: debug.match }, null, 2)}</pre>
      </details>
    </aside>
  );
}
