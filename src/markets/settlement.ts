import { requireRule, type MarketSpec, type Result } from "../live/types.ts";
import type { Group } from "./model.ts";
export function verifyGroupMapping(mapping: MarketSpec[], groups: Group[]) {
  requireRule(
    mapping.length === groups.length &&
      mapping.every((m, i) => {
        const g = groups[i];
        return (
          g.id === m.id &&
          g.target === m.target &&
          g.outcomes.length === m.outcomes.length &&
          g.legs.length === m.outcomes.length &&
          m.outcomes.every(
            (key, k) => key === g.outcomes[k] && key === g.legs[k].key,
          )
        );
      }),
    "Market commitment mapping differs from the match.",
    503,
  );
}
export function winningLeg(group: MarketSpec, result: Result) {
  const winner =
    group.target === null ? result.winner : result.assignments[group.target];
  const index = winner === null ? -1 : group.outcomes.indexOf(winner);
  requireRule(index >= 0, "Unmapped winning outcome.", 503);
  return index;
}
export function nextUnsettledLeg(
  accounts: ({ resolved: boolean; winningSide: number } | null)[],
  winner: number,
) {
  requireRule(
    winner >= -1 && winner < accounts.length,
    "Unmapped group result.",
    503,
  );
  let next: number | null = null;
  accounts.forEach((m, index) => {
    if (!m) requireRule(winner === -1, "Missing leg.", 503);
    else if (m.resolved)
      requireRule(
        m.winningSide === (index === winner ? 1 : 2),
        "Unexpected winning side.",
        503,
      );
    else next ??= index;
  });
  return next;
}
