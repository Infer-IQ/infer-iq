import { buildIndex, catalog, legacyCatalog } from "./content.ts";
import { agents } from "./profiles.ts";
import type { Action, MatchView, Seat } from "./types.ts";

// Fixed football knowledge is independent of every live match. Lookups below use
// only clues already visible to this seat, against names in its own shortlist.
const index = buildIndex([...catalog, ...legacyCatalog]);
export function decisions(
  v: MatchView,
  seats: Seat[],
  strategy: string,
  step: "clue" | "intel" | "predict",
): Action[] {
  const own = v.own!;
  const profile = agents.find((a) => a.id === strategy)!;
  const compatible = (target: string) =>
    v.cards.filter(
      (c) =>
        c.id !== own.card &&
        v.history
          .filter((h) => h.target === target && index.has(h.id))
          .every((h) => index.get(h.id)?.includes(c.id)) &&
        (own.intel?.target !== target || own.intel.possible.includes(c.id)),
    );
  if (step === "clue") {
    const prior = v.history.filter((h) => h.target === own.id);
    const remaining = v.cards.filter((c) =>
      prior.every((h) => index.get(h.id)?.includes(c.id)),
    );
    const objective = remaining.length * profile.conceal;
    const cost = (id: string) =>
      Math.abs(
        remaining.filter((c) => index.get(id)?.includes(c.id)).length -
          objective,
      );
    const best = [...own.options].sort((a, b) => cost(a.id) - cost(b.id))[0];
    return [{ type: "clue", clue: best.id }];
  }
  const targets = seats
    .filter(
      (s) =>
        s.id !== own.id &&
        !own.predictions.some((p) => p.target === s.id && p.locked),
    )
    .map((s) => ({ id: s.id, choices: compatible(s.id) }))
    .sort((a, b) => a.choices.length - b.choices.length);
  if (!targets.length) return [];
  if (step === "intel") {
    const target = targets[targets.length - 1],
      clue = v.history.find((c) => c.target === target.id && index.has(c.id));
    if (strategy === "IQ-02" && target.choices.length >= 3)
      return [
        {
          type: "lifeline",
          kind: "scan",
          target: target.id,
          cards: target.choices.slice(0, 3).map((c) => c.id),
        },
      ];
    if (strategy === "IQ-04" && clue)
      return [
        { type: "lifeline", kind: "dive", target: target.id, clue: clue.id },
      ];
    return [
      {
        type: "lifeline",
        kind: "investigate",
        target: target.id,
        question: strategy === "IQ-03" ? "association" : "year",
      },
    ];
  }
  // Retain editable assignments until replaced so every intermediate command is legal.
  const used = new Map(own.predictions.map((p) => [p.card, p.target]));
  used.set(own.card, own.id);
  const output: Action[] = [];
  for (const target of targets) {
    const available = (id: string) =>
      !used.has(id) || used.get(id) === target.id;
    const valid = target.choices.filter((c) => available(c.id));
    const old = own.predictions.find((p) => p.target === target.id);
    const best =
      valid.find((c) => c.id === old?.card) ??
      valid[0] ??
      v.cards.find((c) => available(c.id))!;
    const probability = valid.length ? 1 / valid.length : 0;
    const confidence =
      probability >= 0.999
        ? 100
        : strategy === "IQ-02"
          ? 75
          : strategy === "IQ-05"
            ? probability > 1 / 3
              ? 100
              : 25
            : probability >= 0.5
              ? 50
              : 25;
    const expected =
      probability * ((6 - v.round) * 100 + confidence * 10) -
      (1 - probability) * confidence * 5;
    const threshold =
      profile.threshold - (strategy === "IQ-03" ? (v.round - 1) * 0.09 : 0);
    const lock =
      v.round === 5 ||
      (probability >= threshold && (strategy !== "IQ-05" || expected >= 250));
    if (old) used.delete(old.card);
    used.set(best.id, target.id);
    output.push({
      type: lock ? "lock" : "predict",
      target: target.id,
      card: best.id,
      confidence,
      confirm: lock,
    });
  }
  return output;
}
