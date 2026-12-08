import { assertGameRule } from "./errors.ts";
import type {
  ClueDefinition,
  ClueFamily,
  ClueOption,
  CluePredicate,
  FootballClubCard,
  SystemClueRound,
} from "./types.ts";

export const SYSTEM_CLUE_ROUNDS = [1, 2, 4] as const satisfies readonly SystemClueRound[];

export const PREFERRED_CLUE_WORD_COUNT_MAX = 10;

export const PROHIBITED_VAGUE_CLUE_PHRASES = [
  "rich history",
  "successful club",
  "passionate fans",
  "well known",
  "major competitions",
  "famous players",
  "domestic success",
  "big club",
  "strong football tradition",
  "has rivals",
  "won trophies",
  "has supporters",
] as const;

const PROHIBITED_SUBJECTIVE_WORDS = [
  "famous",
  "historic",
  "iconic",
  "major",
  "popular",
  "prestigious",
  "successful",
] as const;

const ROUND_COVERAGE_TARGETS: Readonly<
  Record<SystemClueRound, Readonly<{ minimumRatio: number; maximumRatio: number }>>
> = {
  1: { minimumRatio: 1 / 3, maximumRatio: 3 / 5 },
  2: { minimumRatio: 1 / 5, maximumRatio: 2 / 5 },
  4: { minimumRatio: 2 / 15, maximumRatio: 4 / 15 },
};

export type ClueQualityFlag =
  | "TOO VAGUE"
  | "TOO STRONG"
  | "TOO LONG"
  | "DUPLICATE FACT"
  | "SUBJECTIVE"
  | "UNVERIFIED";

export interface ClueCoverageBand {
  minimumMatches: number;
  maximumMatches: number;
  targetMatches: number;
}

export interface GeneratedClueOptions {
  options: readonly ClueOption[];
  warnings: readonly string[];
}

export interface ClueAuditEntry {
  clueId: string;
  text: string;
  family: ClueFamily;
  factKey: string;
  matchingCardIds: readonly string[];
  matchingCardNames: readonly string[];
  matchingCandidateCount: number;
  candidatePoolSize: number;
  informationGain: number;
  allowedRounds: readonly SystemClueRound[];
  targetRounds: readonly SystemClueRound[];
  wordCount: number;
  qualityStatus: "Good" | "Review";
  qualityFlags: readonly ClueQualityFlag[];
  isGiveaway: boolean;
}

export function isSystemClueRound(round: number): round is SystemClueRound {
  return SYSTEM_CLUE_ROUNDS.includes(round as SystemClueRound);
}

export function getClueWordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}

function normalizeClueText(text: string): string {
  return text
    .toLocaleLowerCase("en")
    .replace(/[’']/gu, "'")
    .replace(/[^a-z0-9+'\s-]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function containsWholeWord(text: string, word: string): boolean {
  return new RegExp(`(?:^|\\s)${word}(?:$|\\s)`, "u").test(text);
}

function getDefinitionSignature(definition: ClueDefinition): string {
  return JSON.stringify(definition.predicate);
}

function getDuplicateDefinitionSignatures(
  definitions: readonly ClueDefinition[],
): ReadonlySet<string> {
  const counts = new Map<string, number>();

  for (const definition of definitions) {
    const signature = getDefinitionSignature(definition);
    counts.set(signature, (counts.get(signature) ?? 0) + 1);
  }

  return new Set(
    [...counts.entries()]
      .filter(([, count]) => count > 1)
      .map(([signature]) => signature),
  );
}

function numberMatchesRange(
  value: number,
  range: Readonly<{ minInclusive?: number; maxInclusive?: number; maxExclusive?: number }>,
): boolean {
  return (range.minInclusive === undefined || value >= range.minInclusive)
    && (range.maxInclusive === undefined || value <= range.maxInclusive)
    && (range.maxExclusive === undefined || value < range.maxExclusive);
}

export function doesClueApplyToCard(
  predicate: CluePredicate,
  card: FootballClubCard,
): boolean {
  switch (predicate.kind) {
    case "campaign":
      return predicate.clubs.includes(card.id);
    case "all":
      return predicate.predicates.every((part) => doesClueApplyToCard(part, card));
    case "country":
      return predicate.values.includes(card.facts.country);
    case "color": {
      const matches = predicate.values.map((color) => (
        card.facts.traditionalColors.includes(color)
      ));
      return predicate.mode === "all" ? matches.every(Boolean) : matches.some(Boolean);
    }
    case "home_pattern":
      return predicate.values.includes(card.facts.traditionalHomePattern);
    case "founded":
      return numberMatchesRange(card.facts.foundedYear, predicate);
    case "geography":
      return card.facts.geography[predicate.fact] === predicate.value;
    case "stadium_capacity":
      return numberMatchesRange(card.facts.stadiumCapacity, predicate);
    case "european_cup_titles":
      return numberMatchesRange(card.facts.honors.europeanCupTitles, predicate);
    case "honors":
      return card.facts.honors[predicate.fact] === predicate.value;
    case "identity":
      return card.facts.identity[predicate.fact] === predicate.value;
  }
}

export function getMatchingCandidateCards(
  definition: ClueDefinition,
  candidatePool: readonly FootballClubCard[],
): readonly FootballClubCard[] {
  return candidatePool.filter((card) => doesClueApplyToCard(definition.predicate, card));
}

export function calculateInformationGain(
  candidatePoolSize: number,
  matchingCandidateCount: number,
): number {
  assertGameRule(
    candidatePoolSize > 0
      && matchingCandidateCount > 0
      && matchingCandidateCount <= candidatePoolSize,
    "INVALID_INPUT",
    "Information gain requires a valid candidate coverage count.",
  );

  return Math.round(Math.log2(candidatePoolSize / matchingCandidateCount) * 1_000) / 1_000;
}

export function getClueCoverageBand(
  round: SystemClueRound,
  candidatePoolSize: number,
): ClueCoverageBand {
  const target = ROUND_COVERAGE_TARGETS[round];
  const minimumMatches = Math.max(2, Math.ceil(candidatePoolSize * target.minimumRatio));
  const maximumMatches = Math.max(
    minimumMatches,
    Math.floor(candidatePoolSize * target.maximumRatio),
  );

  return {
    minimumMatches,
    maximumMatches,
    targetMatches: (minimumMatches + maximumMatches) / 2,
  };
}

function createOption(
  definition: ClueDefinition,
  matches: readonly FootballClubCard[],
  candidatePoolSize: number,
): ClueOption {
  return {
    clueId: definition.id,
    family: definition.family,
    factKey: definition.factKey,
    text: definition.text,
    matchingCandidateCount: matches.length,
    informationGain: calculateInformationGain(candidatePoolSize, matches.length),
    matchedCardIds: matches.map((card) => card.id),
  };
}

interface CombinationScore {
  familyPenalty: number;
  previousFactPenalty: number;
  duplicateFactPenalty: number;
  coverageSpread: number;
  targetDistance: number;
  wordCountTotal: number;
  stableKey: string;
}

function scoreCombination(
  options: readonly ClueOption[],
  targetMatches: number,
  previouslyShownFactKeys: ReadonlySet<string>,
): CombinationScore {
  const coverages = options.map((option) => option.matchingCandidateCount);
  const distinctFamilies = new Set(options.map((option) => option.family)).size;

  return {
    familyPenalty: options.length - distinctFamilies,
    previousFactPenalty: options.filter((option) => (
      previouslyShownFactKeys.has(option.factKey)
    )).length,
    duplicateFactPenalty: options.length - new Set(options.map((option) => option.factKey)).size,
    coverageSpread: Math.max(...coverages) - Math.min(...coverages),
    targetDistance: coverages.reduce(
      (total, coverage) => total + Math.abs(coverage - targetMatches),
      0,
    ),
    wordCountTotal: options.reduce(
      (total, option) => total + getClueWordCount(option.text),
      0,
    ),
    stableKey: options.map((option) => option.clueId).sort().join("|"),
  };
}

function isBetterScore(left: CombinationScore, right: CombinationScore): boolean {
  const numericKeys = [
    "familyPenalty",
    "previousFactPenalty",
    "duplicateFactPenalty",
    "coverageSpread",
    "targetDistance",
    "wordCountTotal",
  ] as const;

  for (const key of numericKeys) {
    if (left[key] !== right[key]) {
      return left[key] < right[key];
    }
  }

  return left.stableKey < right.stableKey;
}

function chooseBalancedFour(
  candidates: readonly ClueOption[],
  targetMatches: number,
  previouslyShownFactKeys: ReadonlySet<string>,
): readonly ClueOption[] {
  let best: readonly ClueOption[] | null = null;
  let bestScore: CombinationScore | null = null;

  for (let first = 0; first < candidates.length - 3; first += 1) {
    for (let second = first + 1; second < candidates.length - 2; second += 1) {
      for (let third = second + 1; third < candidates.length - 1; third += 1) {
        for (let fourth = third + 1; fourth < candidates.length; fourth += 1) {
          const combination = [
            candidates[first], candidates[second], candidates[third], candidates[fourth],
          ];
          const score = scoreCombination(
            combination,
            targetMatches,
            previouslyShownFactKeys,
          );

          if (bestScore === null || isBetterScore(score, bestScore)) {
            best = combination;
            bestScore = score;
          }
        }
      }
    }
  }

  assertGameRule(
    best !== null,
    "CLUE_OPTIONS_INSUFFICIENT",
    "Four safe clue options could not be balanced for this card.",
  );

  return [...best].sort((left, right) => (
    left.family.localeCompare(right.family) || left.clueId.localeCompare(right.clueId)
  ));
}

export interface GenerateClueOptionsInput {
  card: FootballClubCard;
  candidatePool: readonly FootballClubCard[];
  definitions: readonly ClueDefinition[];
  round: SystemClueRound;
  previouslyShownClueIds?: ReadonlySet<string>;
  previouslyShownFactKeys?: ReadonlySet<string>;
}

export function generateClueOptions(
  input: GenerateClueOptionsInput,
): GeneratedClueOptions {
  const previousIds = input.previouslyShownClueIds ?? new Set<string>();
  const previousFactKeys = input.previouslyShownFactKeys ?? new Set<string>();
  const definitionIds = new Set<string>();

  for (const definition of input.definitions) {
    assertGameRule(
      !definitionIds.has(definition.id),
      "INVALID_INPUT",
      `Clue definition ${definition.id} appears more than once.`,
    );
    definitionIds.add(definition.id);
  }

  assertGameRule(
    input.candidatePool.some((candidate) => candidate.id === input.card.id),
    "INVALID_INPUT",
    `${input.card.name} is not present in the candidate pool used for clue verification.`,
  );

  const auditById = new Map(
    createClueAudit(input.definitions, input.candidatePool).map((entry) => (
      [entry.clueId, entry] as const
    )),
  );

  const safeOptions = input.definitions.flatMap((definition): ClueOption[] => {
    const audit = auditById.get(definition.id);

    if (
      definition.validation !== "curated"
      || !definition.allowedRounds.includes(input.round)
      || previousIds.has(definition.id)
      || !doesClueApplyToCard(definition.predicate, input.card)
      || !audit
      || audit.qualityFlags.length > 0
    ) {
      return [];
    }

    const matches = getMatchingCandidateCards(definition, input.candidatePool);
    return matches.length >= 2
      ? [createOption(definition, matches, input.candidatePool.length)]
      : [];
  });

  const band = getClueCoverageBand(input.round, input.candidatePool.length);
  const idealOptions = safeOptions.filter((option) => (
    option.matchingCandidateCount >= band.minimumMatches
      && option.matchingCandidateCount <= band.maximumMatches
  ));
  const warnings: string[] = [];
  const candidates = idealOptions.length >= 4 ? idealOptions : safeOptions;

  if (idealOptions.length < 4) {
    warnings.push(
      `${input.card.name} / Round ${input.round}: only ${idealOptions.length} clues fit `
      + `the ${band.minimumMatches}–${band.maximumMatches} target; nearest safe clues used.`,
    );
  }

  assertGameRule(
    candidates.length >= 4,
    "CLUE_OPTIONS_INSUFFICIENT",
    `${input.card.name} does not have four safe truthful clues for Round ${input.round}.`,
  );

  const options = chooseBalancedFour(candidates, band.targetMatches, previousFactKeys);
  const familyCount = new Set(options.map((option) => option.family)).size;

  if (familyCount < 4) {
    warnings.push(
      `${input.card.name} / Round ${input.round}: ${familyCount} clue families represented.`,
    );
  }

  const factCount = new Set(options.map((option) => option.factKey)).size;

  if (factCount < 4) {
    warnings.push(
      `${input.card.name} / Round ${input.round}: ${factCount} distinct facts represented.`,
    );
  }

  return { options, warnings };
}

export function createClueAudit(
  definitions: readonly ClueDefinition[],
  candidatePool: readonly FootballClubCard[],
): readonly ClueAuditEntry[] {
  const duplicateSignatures = getDuplicateDefinitionSignatures(definitions);

  return definitions.map((definition): ClueAuditEntry => {
    const matches = getMatchingCandidateCards(definition, candidatePool);
    const targetRounds = SYSTEM_CLUE_ROUNDS.filter((round) => {
      const band = getClueCoverageBand(round, candidatePool.length);
      return matches.length >= band.minimumMatches && matches.length <= band.maximumMatches;
    });
    const qualityFlags: ClueQualityFlag[] = [];
    const normalizedText = normalizeClueText(definition.text);
    const allowedTargetRounds = targetRounds.filter((round) => (
      definition.allowedRounds.includes(round)
    ));
    const isTooStrongForAllowedRounds = matches.length > 0
      && definition.allowedRounds.every((round) => (
        matches.length < getClueCoverageBand(round, candidatePool.length).minimumMatches
      ));
    const isTooBroadForAllowedRounds = definition.allowedRounds.every((round) => (
      matches.length > getClueCoverageBand(round, candidatePool.length).maximumMatches
    ));

    if (getClueWordCount(definition.text) > PREFERRED_CLUE_WORD_COUNT_MAX) {
      qualityFlags.push("TOO LONG");
    }

    if (
      PROHIBITED_VAGUE_CLUE_PHRASES.some((phrase) => normalizedText.includes(phrase))
      || matches.length === candidatePool.length
      || (allowedTargetRounds.length === 0 && isTooBroadForAllowedRounds)
    ) {
      qualityFlags.push("TOO VAGUE");
    }

    if (
      matches.length === 1
      || (allowedTargetRounds.length === 0 && isTooStrongForAllowedRounds)
    ) {
      qualityFlags.push("TOO STRONG");
    }

    if (PROHIBITED_SUBJECTIVE_WORDS.some((word) => containsWholeWord(normalizedText, word))) {
      qualityFlags.push("SUBJECTIVE");
    }

    if (duplicateSignatures.has(getDefinitionSignature(definition))) {
      qualityFlags.push("DUPLICATE FACT");
    }

    if (definition.validation !== "curated" || matches.length === 0) {
      qualityFlags.push("UNVERIFIED");
    }

    return {
      clueId: definition.id,
      text: definition.text,
      family: definition.family,
      factKey: definition.factKey,
      matchingCardIds: matches.map((card) => card.id),
      matchingCardNames: matches.map((card) => card.name),
      matchingCandidateCount: matches.length,
      candidatePoolSize: candidatePool.length,
      informationGain: matches.length > 0
        ? calculateInformationGain(candidatePool.length, matches.length)
        : Number.POSITIVE_INFINITY,
      allowedRounds: [...definition.allowedRounds],
      targetRounds,
      wordCount: getClueWordCount(definition.text),
      qualityStatus: qualityFlags.length === 0 ? "Good" : "Review",
      qualityFlags,
      isGiveaway: matches.length === 1,
    };
  });
}
