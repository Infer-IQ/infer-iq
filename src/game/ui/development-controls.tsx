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
  onResolveTimeout: () => void;
}

export function DevelopmentDebugPanel({
  debug,
  match,
  busyAction,
  onNextPhase,
  onResetMatch,
  onResolveTimeout,
}: DebugPanelProps) {
  const authoritativeClueRound = debug.match?.clueRounds.find((clueRound) => (
    clueRound.round === debug.match?.currentRound
  ));
  const canAdvance = match.currentPhase !== "results"
    && authoritativeClueRound?.status !== "selecting";
  const cardName = (cardId: string) => (
    debug.match?.cardPoolSnapshot.find((card) => card.id === cardId)?.name ?? cardId
  );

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
            disabled={!canAdvance || busyAction !== null}
            onClick={onNextPhase}
            type="button"
          >
            {busyAction === "next-phase" ? "Advancing…" : "Next Phase"}
          </button>
          {authoritativeClueRound?.status === "selecting" ? (
            <button
              className={styles.smallButton}
              disabled={busyAction !== null}
              onClick={onResolveTimeout}
              type="button"
            >
              {busyAction === "resolve-timeout" ? "Resolving…" : "Resolve Timeout"}
            </button>
          ) : null}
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
        <div>
          <dt>Clue state</dt>
          <dd>{authoritativeClueRound?.status ?? "Not a clue round"}</dd>
        </div>
        <div>
          <dt>Selection deadline</dt>
          <dd>{authoritativeClueRound?.selectionDeadlineAt ?? "—"}</dd>
        </div>
        <div>
          <dt>Round end</dt>
          <dd>{authoritativeClueRound?.roundEndsAt ?? "—"}</dd>
        </div>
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

      {debug.clueWarnings.length > 0 ? (
        <section className={styles.debugWarnings} aria-labelledby="clue-warning-title">
          <h3 id="clue-warning-title">Clue quality warnings</h3>
          <ul>
            {debug.clueWarnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        </section>
      ) : null}

      {authoritativeClueRound ? (
        <details className={styles.debugClueState} open>
          <summary>Authoritative private clue state</summary>
          <div className={styles.debugPlayerClues}>
            {authoritativeClueRound.players.map((selection) => {
              const player = debug.room.players.find((candidate) => (
                candidate.id === selection.playerId
              ));

              return (
                <section key={selection.playerId}>
                  <h3>{player?.displayName ?? selection.playerId}</h3>
                  <p>
                    Locked: <code>{selection.lockedClueId ?? "No"}</code>
                    {selection.lockSource ? ` · ${selection.lockSource}` : ""}
                  </p>
                  <ol>
                    {selection.options.map((option) => (
                      <li key={option.clueId}>
                        <strong>{option.text}</strong>
                        <span>
                          {option.family} · {option.matchingCandidateCount}/
                          {debug.match?.cardPoolSnapshot.length ?? 0} · {option.informationGain} bits
                        </span>
                        <small>{option.matchedCardIds.map(cardName).join(", ")}</small>
                      </li>
                    ))}
                  </ol>
                </section>
              );
            })}
          </div>
        </details>
      ) : null}

      <details className={styles.clueAudit}>
        <summary>Clue audit · {debug.clueAudit.length} validated definitions</summary>
        <div className={styles.clueAuditList}>
          {debug.clueAudit.map((entry) => (
            <article key={entry.clueId}>
              <strong>{entry.text}</strong>
              <dl className={styles.clueAuditFacts}>
                <div><dt>Word count</dt><dd>{entry.wordCount}</dd></div>
                <div><dt>Family</dt><dd>{entry.family}</dd></div>
                <div>
                  <dt>Current pool matches</dt>
                  <dd>{entry.matchingCandidateCount} / {entry.candidatePoolSize}</dd>
                </div>
                <div>
                  <dt>Matching clubs</dt>
                  <dd>{entry.matchingCardNames.join(", ")}</dd>
                </div>
                <div><dt>Information score</dt><dd>{entry.informationGain} bits</dd></div>
                <div>
                  <dt>Round eligibility</dt>
                  <dd>{entry.allowedRounds.map((round) => `Round ${round}`).join(", ")}</dd>
                </div>
                <div>
                  <dt>Quality status</dt>
                  <dd>
                    {entry.qualityStatus === "Good"
                      ? "Good"
                      : entry.qualityFlags.join(" · ")}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      </details>

      <details className={styles.rawState}>
        <summary>Room and match JSON</summary>
        <pre>{JSON.stringify({ room: debug.room, match: debug.match }, null, 2)}</pre>
      </details>
    </aside>
  );
}
