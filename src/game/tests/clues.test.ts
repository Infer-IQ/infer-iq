import assert from "node:assert/strict";
import test from "node:test";

import {
  PREFERRED_CLUE_WORD_COUNT_MAX,
  createClueAudit,
  doesClueApplyToCard,
  generateClueOptions,
  getClueCoverageBand,
  getClueWordCount,
} from "../domain/clues.ts";
import type { ClueDefinition, SystemClueRound } from "../domain/types.ts";
import { FOOTBALL_CLUB_CARDS } from "../fixtures/football-clubs.ts";
import { FOOTBALL_CLUE_DEFINITIONS } from "../fixtures/football-clues.ts";

const ROUNDS = [1, 2, 4] as const satisfies readonly SystemClueRound[];

function generateAllRoundsForCard(cardIndex: number) {
  const card = FOOTBALL_CLUB_CARDS[cardIndex];
  const shownIds = new Set<string>();
  const shownFactKeys = new Set<string>();

  return ROUNDS.map((round) => {
    const generated = generateClueOptions({
      card,
      candidatePool: FOOTBALL_CLUB_CARDS,
      definitions: FOOTBALL_CLUE_DEFINITIONS,
      round,
      previouslyShownClueIds: shownIds,
      previouslyShownFactKeys: shownFactKeys,
    });

    generated.options.forEach((option) => {
      shownIds.add(option.clueId);
      shownFactKeys.add(option.factKey);
    });

    return { round, ...generated };
  });
}

test("every club receives exactly four unique, truthful, validated clues per clue round", () => {
  for (let cardIndex = 0; cardIndex < FOOTBALL_CLUB_CARDS.length; cardIndex += 1) {
    const card = FOOTBALL_CLUB_CARDS[cardIndex];

    for (const generated of generateAllRoundsForCard(cardIndex)) {
      assert.equal(generated.options.length, 4, `${card.name} / Round ${generated.round}`);
      assert.equal(new Set(generated.options.map((option) => option.clueId)).size, 4);

      for (const option of generated.options) {
        const definition = FOOTBALL_CLUE_DEFINITIONS.find((candidate) => (
          candidate.id === option.clueId
        ));
        assert.ok(definition);
        assert.equal(definition.validation, "curated");
        assert.ok(
          (definition.allowedRounds as readonly SystemClueRound[]).includes(generated.round),
        );
        assert.ok(doesClueApplyToCard(definition.predicate, card));
        assert.ok(option.matchedCardIds.includes(card.id));
        assert.ok(option.matchingCandidateCount >= 2);
      }
    }
  }
});

test("all current options fit their intended strength bands without fallback", () => {
  for (let cardIndex = 0; cardIndex < FOOTBALL_CLUB_CARDS.length; cardIndex += 1) {
    for (const generated of generateAllRoundsForCard(cardIndex)) {
      const band = getClueCoverageBand(generated.round, FOOTBALL_CLUB_CARDS.length);
      assert.deepEqual(generated.warnings, []);
      assert.ok(generated.options.every((option) => (
        option.matchingCandidateCount >= band.minimumMatches
          && option.matchingCandidateCount <= band.maximumMatches
      )));
    }
  }
});

test("clue specificity increases from Round 1 to Round 2 to Round 4", () => {
  const coverageByRound = new Map<SystemClueRound, number[]>();

  for (let cardIndex = 0; cardIndex < FOOTBALL_CLUB_CARDS.length; cardIndex += 1) {
    for (const generated of generateAllRoundsForCard(cardIndex)) {
      const coverages = coverageByRound.get(generated.round) ?? [];
      coverages.push(...generated.options.map((option) => option.matchingCandidateCount));
      coverageByRound.set(generated.round, coverages);
    }
  }

  const average = (round: SystemClueRound) => {
    const values = coverageByRound.get(round) ?? [];
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  };

  assert.ok(average(1) > average(2));
  assert.ok(average(2) > average(4));
});

test("shown clues never return and clue-family diversity is maximized", () => {
  for (let cardIndex = 0; cardIndex < FOOTBALL_CLUB_CARDS.length; cardIndex += 1) {
    const allOptions = generateAllRoundsForCard(cardIndex).flatMap((round) => round.options);

    assert.equal(new Set(allOptions.map((option) => option.clueId)).size, 12);

    for (let index = 0; index < allOptions.length; index += 4) {
      assert.equal(
        new Set(allOptions.slice(index, index + 4).map((option) => option.family)).size,
        4,
      );
      assert.equal(
        new Set(allOptions.slice(index, index + 4).map((option) => option.factKey)).size,
        4,
      );
    }
  }
});

test("the clue audit contains only concise, verified, good-quality definitions", () => {
  const audit = createClueAudit(FOOTBALL_CLUE_DEFINITIONS, FOOTBALL_CLUB_CARDS);

  assert.equal(audit.length, FOOTBALL_CLUE_DEFINITIONS.length);
  assert.ok(audit.every((entry) => entry.matchingCandidateCount >= 2));
  assert.ok(audit.every((entry) => !entry.isGiveaway));
  assert.ok(audit.every((entry) => entry.wordCount <= PREFERRED_CLUE_WORD_COUNT_MAX));
  assert.ok(audit.every((entry) => entry.qualityStatus === "Good"));
  assert.ok(audit.every((entry) => entry.qualityFlags.length === 0));
});

test("all offered clues respect the preferred scan length", () => {
  const offeredClues = FOOTBALL_CLUB_CARDS.flatMap((_, cardIndex) => (
    generateAllRoundsForCard(cardIndex).flatMap((round) => round.options)
  ));

  assert.ok(offeredClues.every((option) => (
    getClueWordCount(option.text) <= PREFERRED_CLUE_WORD_COUNT_MAX
  )));
});

test("singleton definitions are flagged and never selected", () => {
  const singleton: ClueDefinition = {
    id: "test_singleton_arsenal_1886",
    family: "history",
    factKey: "founded:1886",
    text: "Founded in 1886.",
    predicate: { kind: "founded", minInclusive: 1886, maxInclusive: 1886 },
    allowedRounds: [4],
    validation: "curated",
  };
  const definitions = [...FOOTBALL_CLUE_DEFINITIONS, singleton];
  const auditEntry = createClueAudit(definitions, FOOTBALL_CLUB_CARDS).find((entry) => (
    entry.clueId === singleton.id
  ));
  const generated = generateClueOptions({
    card: FOOTBALL_CLUB_CARDS[0],
    candidatePool: FOOTBALL_CLUB_CARDS,
    definitions,
    round: 4,
  });

  assert.ok(auditEntry?.qualityFlags.includes("TOO STRONG"));
  assert.ok(!generated.options.some((option) => option.clueId === singleton.id));
});

test("prohibited vague definitions are flagged and never selected", () => {
  const vagueDefinition: ClueDefinition = {
    id: "test_vague_history",
    family: "history",
    factKey: "test:vague_history",
    text: "Has a rich history.",
    predicate: { kind: "country", values: ["England", "Germany", "France"] },
    allowedRounds: [1],
    validation: "curated",
  };
  const definitions = [...FOOTBALL_CLUE_DEFINITIONS, vagueDefinition];
  const auditEntry = createClueAudit(definitions, FOOTBALL_CLUB_CARDS).find((entry) => (
    entry.clueId === vagueDefinition.id
  ));
  const generated = generateClueOptions({
    card: FOOTBALL_CLUB_CARDS[0],
    candidatePool: FOOTBALL_CLUB_CARDS,
    definitions,
    round: 1,
  });

  assert.ok(auditEntry?.qualityFlags.includes("TOO VAGUE"));
  assert.ok(!generated.options.some((option) => option.clueId === vagueDefinition.id));
});

test("the quality audit flags long, subjective, duplicate, and unverified definitions", () => {
  const baseDefinition: ClueDefinition = {
    id: "test_quality_base",
    family: "geography",
    factKey: "test:quality_duplicate",
    text: "This famous club is based somewhere in England, Germany, or France today.",
    predicate: { kind: "country", values: ["England", "Germany", "France"] },
    allowedRounds: [1],
    validation: "unverified",
  };
  const duplicateDefinition: ClueDefinition = {
    ...baseDefinition,
    id: "test_quality_duplicate",
    validation: "curated",
  };
  const audit = createClueAudit(
    [baseDefinition, duplicateDefinition],
    FOOTBALL_CLUB_CARDS,
  );

  assert.ok(audit[0].qualityFlags.includes("TOO LONG"));
  assert.ok(audit[0].qualityFlags.includes("SUBJECTIVE"));
  assert.ok(audit[0].qualityFlags.includes("DUPLICATE FACT"));
  assert.ok(audit[0].qualityFlags.includes("UNVERIFIED"));
  assert.ok(audit[1].qualityFlags.includes("DUPLICATE FACT"));
});

test("duplicate clue IDs are rejected before option generation", () => {
  const duplicate = FOOTBALL_CLUE_DEFINITIONS[0];

  assert.throws(() => generateClueOptions({
    card: FOOTBALL_CLUB_CARDS[0],
    candidatePool: FOOTBALL_CLUB_CARDS,
    definitions: [...FOOTBALL_CLUE_DEFINITIONS, duplicate],
    round: 1,
  }));
});
