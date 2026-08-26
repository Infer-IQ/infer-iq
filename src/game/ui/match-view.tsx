import Link from "next/link";

import type { DevelopmentDebugState } from "../api/contracts.ts";
import { isActiveGameplayPhase } from "../domain/state-machine.ts";
import type { PlayerMatchView, Room } from "../domain/types.ts";
import {
  DevelopmentDebugPanel,
  ViewerSwitcher,
} from "./development-controls";
import { ClueRoundView, PublicClueHistory } from "./clue-round-view";
import styles from "./game-room.module.css";

const PHASE_LABELS: Readonly<Record<PlayerMatchView["currentPhase"], string>> = {
  round_1: "Round 1 / System Clue",
  round_2: "Round 2 / System Clue",
  round_3: "Round 3 / Deduction",
  round_4: "Round 4 / Final System Clue",
  round_5: "Round 5 / Final Lock-In",
  reveal: "Reveal",
  results: "Results",
};

interface MatchViewProps {
  room: Room;
  match: PlayerMatchView;
  debug?: DevelopmentDebugState;
  isDevelopment: boolean;
  busyAction: string | null;
  onChangeViewer: (playerId: string) => void;
  onConfirmClue: (clueId: string) => void;
  onNextPhase: () => void;
  onResetMatch: () => void;
  onResolveTimeout: () => void;
  onAdvancePracticePhase: () => void;
  onLeaveGame: () => void;
  onPlayAgain: () => void;
}

interface PracticePhasePanelProps {
  phase: PlayerMatchView["currentPhase"];
  busyAction: string | null;
  onAdvance: () => void;
  onLeaveGame: () => void;
  onPlayAgain: () => void;
}

function PracticePhasePanel({
  phase,
  busyAction,
  onAdvance,
  onLeaveGame,
  onPlayAgain,
}: PracticePhasePanelProps) {
  if (phase === "round_3") {
    return (
      <section className={styles.practicePhasePanel} aria-labelledby="practice-phase-title">
        <p className={styles.eyebrow}>Practice checkpoint</p>
        <h2 id="practice-phase-title">Deduction phase</h2>
        <p>Player-led deduction arrives in the next milestone.</p>
        <button
          className={styles.primaryButton}
          disabled={busyAction !== null}
          onClick={onAdvance}
          type="button"
        >
          {busyAction === "continue-practice" ? "Continuing…" : "Continue"}
        </button>
      </section>
    );
  }

  if (phase === "round_5") {
    return (
      <section className={styles.practicePhasePanel} aria-labelledby="practice-phase-title">
        <p className={styles.eyebrow}>Practice checkpoint</p>
        <h2 id="practice-phase-title">Final lock-in</h2>
        <p>Final prediction locking arrives in a later milestone.</p>
        <button
          className={styles.primaryButton}
          disabled={busyAction !== null}
          onClick={onAdvance}
          type="button"
        >
          {busyAction === "continue-practice" ? "Continuing…" : "Continue"}
        </button>
      </section>
    );
  }

  if (phase === "reveal") {
    return (
      <section className={styles.practicePhasePanel} aria-labelledby="practice-phase-title">
        <p className={styles.eyebrow}>Reveal foundation</p>
        <h2 id="practice-phase-title">The evidence is complete.</h2>
        <p>Prediction scoring and the full identity reveal arrive in Milestone 3.</p>
        <button
          className={styles.primaryButton}
          disabled={busyAction !== null}
          onClick={onAdvance}
          type="button"
        >
          {busyAction === "continue-practice" ? "Opening Results…" : "View Results"}
        </button>
      </section>
    );
  }

  if (phase === "results") {
    return (
      <section className={styles.practicePhasePanel} aria-labelledby="practice-phase-title">
        <p className={styles.eyebrow}>Practice complete</p>
        <h2 id="practice-phase-title">You read the whole room.</h2>
        <p>Start again with a fresh room and new hidden-card assignments.</p>
        <div className={styles.practiceResultActions}>
          <button
            className={styles.primaryButton}
            disabled={busyAction !== null}
            onClick={onPlayAgain}
            type="button"
          >
            {busyAction === "play-again" ? "Preparing…" : "Play Again"}
          </button>
          <Link className={styles.secondaryButton} href="/play" onClick={onLeaveGame}>
            Return to Play
          </Link>
        </div>
      </section>
    );
  }

  return null;
}

export function MatchView({
  room,
  match,
  debug,
  isDevelopment,
  busyAction,
  onChangeViewer,
  onConfirmClue,
  onNextPhase,
  onResetMatch,
  onResolveTimeout,
  onAdvancePracticePhase,
  onLeaveGame,
  onPlayAgain,
}: MatchViewProps) {
  const viewer = match.players.find((player) => player.isViewer);

  if (!viewer || !viewer.isViewer) {
    return <p className={styles.errorMessage}>The player view is unavailable.</p>;
  }

  const opponents = match.players.filter((player) => !player.isViewer);
  const phaseLabel = PHASE_LABELS[match.currentPhase];
  const isActiveGameplay = isActiveGameplayPhase(match.currentPhase);
  const isPractice = room.mode === "practice";

  return (
    <div className={styles.matchStack}>
      <div className={styles.gameplayNavigation}>
        {isActiveGameplay ? (
          <Link className={styles.leaveGameLink} href="/play" onClick={onLeaveGame}>
            Leave Game
          </Link>
        ) : null}
      </div>

      {isDevelopment ? (
        <ViewerSwitcher
          players={room.players}
          viewerPlayerId={match.viewerPlayerId}
          busyAction={busyAction}
          onChangeViewer={onChangeViewer}
        />
      ) : null}

      <section className={styles.matchPanel} aria-labelledby="match-title">
        <div className={styles.matchHeading}>
          <div>
            <p className={styles.eyebrow}>
              Football — Clubs{isPractice ? " · Practice" : ""}
            </p>
            <h1 id="match-title">{phaseLabel}</h1>
          </div>
          <div className={styles.roundIndicator} aria-label={`Round ${match.currentRound} of 5`}>
            <span>Round</span>
            <strong>{match.currentRound} <em>/ 5</em></strong>
          </div>
        </div>

        <div className={styles.matchGrid}>
          <section className={styles.ownCardPanel} aria-labelledby="own-card-title">
            <p className={styles.eyebrow} id="own-card-title">Your card</p>
            <div className={styles.hiddenCardFace}>
              <span>Private identity</span>
              <strong>{viewer.hiddenCard.name}</strong>
              <small>{viewer.displayName} · Seat {viewer.seat}</small>
            </div>
          </section>

          <div className={styles.matchActivityColumn}>
            {match.currentClueRound ? (
              <ClueRoundView
                clueRound={match.currentClueRound}
                busyAction={busyAction}
                viewerPlayerId={match.viewerPlayerId}
                onConfirmClue={onConfirmClue}
              />
            ) : isPractice ? (
              <PracticePhasePanel
                phase={match.currentPhase}
                busyAction={busyAction}
                onAdvance={onAdvancePracticePhase}
                onLeaveGame={onLeaveGame}
                onPlayAgain={onPlayAgain}
              />
            ) : null}

            <section className={styles.opponentsPanel} aria-labelledby="opponents-title">
              <div className={styles.sectionTopline}>
                <h2 id="opponents-title">Opponents</h2>
                <span>Concealed</span>
              </div>
              <div className={styles.opponentList}>
                {opponents.map((opponent) => (
                  <article className={styles.opponentCard} key={opponent.id}>
                    <span>Seat 0{opponent.seat}</span>
                    <div className={styles.opponentIdentity}>
                      <strong>{opponent.displayName}</strong>
                      {opponent.playerType === "bot" ? (
                        <span className={styles.botBadge}>Bot</span>
                      ) : null}
                    </div>
                    <div aria-label={`${opponent.displayName}'s card is hidden`}>
                      <i aria-hidden="true" />
                      Hidden Card
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>

        <PublicClueHistory clues={match.revealedClues} players={room.players} />

        <section className={styles.poolPanel} aria-labelledby="pool-title">
          <div className={styles.sectionTopline}>
            <div>
              <p className={styles.eyebrow}>Bounded field</p>
              <h2 id="pool-title">Card pool</h2>
            </div>
            <span>{match.cardPoolSnapshot.length} possibilities</span>
          </div>
          <ul className={styles.cardPoolList}>
            {match.cardPoolSnapshot.map((card, index) => (
              <li key={card.id}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                {card.name}
              </li>
            ))}
          </ul>
        </section>
      </section>

      {isDevelopment && debug ? (
        <DevelopmentDebugPanel
          debug={debug}
          match={match}
          busyAction={busyAction}
          onNextPhase={onNextPhase}
          onResetMatch={onResetMatch}
          onResolveTimeout={onResolveTimeout}
        />
      ) : null}
    </div>
  );
}
