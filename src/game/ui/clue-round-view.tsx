"use client";

import { type KeyboardEvent, useEffect, useMemo, useState } from "react";

import type {
  Player,
  PlayerClueRoundView,
  RevealedClue,
} from "../domain/types.ts";
import styles from "./game-room.module.css";
import {
  buildPlayerPublicClueHistories,
  getDefaultPublicCluePlayerId,
  getPlayerPublicClueHistory,
} from "./public-clue-history.ts";

function useRemainingSeconds(deadlineAt: string): number | null {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const interval = window.setInterval(update, 250);
    return () => window.clearInterval(interval);
  }, [deadlineAt]);

  return now === null
    ? null
    : Math.max(0, Math.ceil((Date.parse(deadlineAt) - now) / 1_000));
}

interface CountdownProps {
  deadlineAt: string;
  label: string;
}

function Countdown({ deadlineAt, label }: CountdownProps) {
  const seconds = useRemainingSeconds(deadlineAt);

  return (
    <div className={styles.clueTimer} role="timer" aria-label={label}>
      <span>{label}</span>
      <strong>{seconds === null ? "—" : `${seconds}s`}</strong>
    </div>
  );
}

interface ClueRoundViewProps {
  clueRound: PlayerClueRoundView;
  busyAction: string | null;
  viewerPlayerId: string;
  onConfirmClue: (clueId: string) => void;
}

export function ClueRoundView({
  clueRound,
  busyAction,
  viewerPlayerId,
  onConfirmClue,
}: ClueRoundViewProps) {
  const [pendingClueId, setPendingClueId] = useState<string | null>(null);
  const viewerSelection = clueRound.viewerSelection;

  useEffect(() => {
    setPendingClueId(null);
  }, [clueRound.round, clueRound.status, viewerPlayerId]);

  const pendingClue = useMemo(() => viewerSelection?.options.find((option) => (
    option.clueId === pendingClueId
  )) ?? null, [pendingClueId, viewerSelection]);

  if (clueRound.status !== "selecting") {
    return (
      <section className={styles.reasoningPanel} aria-labelledby="reasoning-title">
        <div>
          <p className={styles.eyebrow}>Clues revealed</p>
          <h2 id="reasoning-title">Read the field.</h2>
          <p>Every selected clue is now public. Combine it with the earlier rounds.</p>
        </div>
        <Countdown deadlineAt={clueRound.roundEndsAt} label="Reasoning time" />
      </section>
    );
  }

  if (!viewerSelection) {
    return <p className={styles.errorMessage}>Private clue options are unavailable.</p>;
  }

  if (viewerSelection.lockedClue) {
    return (
      <section className={styles.clueLockedPanel} aria-live="polite">
        <div className={styles.lockMark} aria-hidden="true">✓</div>
        <div>
          <p className={styles.eyebrow}>Clue locked</p>
          <h2>Waiting for other players…</h2>
          <blockquote>{viewerSelection.lockedClue.text}</blockquote>
          <p>Your choice is private until every player locks or the timer expires.</p>
        </div>
        <Countdown deadlineAt={clueRound.selectionDeadlineAt} label="Selection closes" />
      </section>
    );
  }

  return (
    <section className={styles.clueChoicePanel} aria-labelledby="clue-choice-title">
      <div className={styles.clueChoiceHeader}>
        <div>
          <p className={styles.eyebrow}>Private choice</p>
          <h2 id="clue-choice-title">Choose what to reveal</h2>
          <p>Four true clues. Confirm one before the timer closes.</p>
        </div>
        <Countdown deadlineAt={clueRound.selectionDeadlineAt} label="Select within" />
      </div>

      {pendingClue ? (
        <div className={styles.clueConfirmation} role="dialog" aria-labelledby="confirm-title">
          <p className={styles.eyebrow}>Are you sure?</p>
          <h3 id="confirm-title">Lock this clue?</h3>
          <blockquote>{pendingClue.text}</blockquote>
          <p>This choice cannot be changed.</p>
          <div className={styles.confirmationActions}>
            <button
              className={styles.primaryButton}
              disabled={busyAction !== null}
              onClick={() => onConfirmClue(pendingClue.clueId)}
              type="button"
            >
              {busyAction === "confirm-clue" ? "Confirming…" : "Confirm"}
            </button>
            <button
              className={styles.secondaryButton}
              disabled={busyAction !== null}
              onClick={() => setPendingClueId(null)}
              type="button"
            >
              Go Back
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.clueOptionGrid}>
          {viewerSelection.options.map((option, index) => (
            <button
              className={styles.clueOption}
              disabled={busyAction !== null}
              key={option.clueId}
              onClick={() => setPendingClueId(option.clueId)}
              type="button"
            >
              <span>{String.fromCharCode(65 + index)}</span>
              <strong>{option.text}</strong>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

interface PublicClueHistoryProps {
  clues: readonly RevealedClue[];
  players: readonly Player[];
}

export function PublicClueHistory({ clues, players }: PublicClueHistoryProps) {
  const histories = useMemo(
    () => buildPlayerPublicClueHistories(players, clues),
    [clues, players],
  );
  const defaultPlayerId = getDefaultPublicCluePlayerId(histories);
  const [selectedPlayerId, setSelectedPlayerId] = useState(defaultPlayerId);

  useEffect(() => {
    if (!histories.some((history) => history.player.id === selectedPlayerId)) {
      setSelectedPlayerId(defaultPlayerId);
    }
  }, [defaultPlayerId, histories, selectedPlayerId]);

  if (clues.length === 0) {
    return null;
  }

  const selectedHistory = getPlayerPublicClueHistory(histories, selectedPlayerId)
    ?? getPlayerPublicClueHistory(histories, defaultPlayerId);

  const selectAdjacentTab = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % histories.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + histories.length) % histories.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = histories.length - 1;
    }

    if (nextIndex === null) {
      return;
    }

    event.preventDefault();
    const nextHistory = histories[nextIndex];
    setSelectedPlayerId(nextHistory.player.id);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]
      ?.focus();
  };

  return (
    <section className={styles.publicClueBoard} aria-labelledby="public-clues-title">
      <div className={styles.sectionTopline}>
        <div>
          <p className={styles.eyebrow}>Shared evidence</p>
          <h2 id="public-clues-title">Public clues</h2>
        </div>
        <span>{clues.length} revealed</span>
      </div>

      <div className={styles.playerClueTabs} role="tablist" aria-label="Player clue histories">
        {histories.map((history, index) => {
          const isSelected = history.player.id === selectedHistory?.player.id;
          const tabId = `clue-tab-${history.player.id}`;
          const panelId = `clue-panel-${history.player.id}`;

          return (
            <button
              aria-controls={panelId}
              aria-selected={isSelected}
              className={isSelected ? styles.playerClueTabActive : styles.playerClueTab}
              id={tabId}
              key={history.player.id}
              onClick={() => setSelectedPlayerId(history.player.id)}
              onKeyDown={(event) => selectAdjacentTab(event, index)}
              role="tab"
              tabIndex={isSelected ? 0 : -1}
              type="button"
            >
              {history.player.displayName}
            </button>
          );
        })}
      </div>

      {selectedHistory ? (
        <div
          aria-labelledby={`clue-tab-${selectedHistory.player.id}`}
          className={styles.playerCluePanel}
          id={`clue-panel-${selectedHistory.player.id}`}
          role="tabpanel"
          tabIndex={0}
        >
          <h3>{selectedHistory.player.displayName}</h3>
          <div className={styles.playerClueTimeline}>
            {selectedHistory.clues.map((clue) => (
              <article key={`${clue.round}-${clue.clueId}`}>
                <span>Round {clue.round}</span>
                <blockquote>{clue.text}</blockquote>
                <small>{clue.family}</small>
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
