import Link from "next/link";

import type { DevelopmentDebugState } from "../api/contracts.ts";
import { isActiveGameplayPhase } from "../domain/state-machine.ts";
import type { Player, PlayerMatchView } from "../domain/types.ts";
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
  roomPlayers: readonly Player[];
  match: PlayerMatchView;
  debug?: DevelopmentDebugState;
  isDevelopment: boolean;
  busyAction: string | null;
  onChangeViewer: (playerId: string) => void;
  onConfirmClue: (clueId: string) => void;
  onNextPhase: () => void;
  onResetMatch: () => void;
  onResolveTimeout: () => void;
}

export function MatchView({
  roomPlayers,
  match,
  debug,
  isDevelopment,
  busyAction,
  onChangeViewer,
  onConfirmClue,
  onNextPhase,
  onResetMatch,
  onResolveTimeout,
}: MatchViewProps) {
  const viewer = match.players.find((player) => player.isViewer);

  if (!viewer || !viewer.isViewer) {
    return <p className={styles.errorMessage}>The player view is unavailable.</p>;
  }

  const opponents = match.players.filter((player) => !player.isViewer);
  const phaseLabel = PHASE_LABELS[match.currentPhase];
  const isActiveGameplay = isActiveGameplayPhase(match.currentPhase);

  return (
    <div className={styles.matchStack}>
      <div className={styles.gameplayNavigation}>
        {isActiveGameplay ? (
          <Link className={styles.leaveGameLink} href="/play">
            Leave Game
          </Link>
        ) : null}
      </div>

      {isDevelopment ? (
        <ViewerSwitcher
          players={roomPlayers}
          viewerPlayerId={match.viewerPlayerId}
          busyAction={busyAction}
          onChangeViewer={onChangeViewer}
        />
      ) : null}

      <section className={styles.matchPanel} aria-labelledby="match-title">
        <div className={styles.matchHeading}>
          <div>
            <p className={styles.eyebrow}>Football — Clubs</p>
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
                    <strong>{opponent.displayName}</strong>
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

        <PublicClueHistory clues={match.revealedClues} players={roomPlayers} />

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
