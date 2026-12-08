import type { Prediction, Seat, Standing } from "./types.ts";
export function scorePrediction(prediction: Prediction, actual: string) {
  if (!prediction.locked) return 0;
  return prediction.card === actual
    ? (6 - prediction.round) * 100 + prediction.confidence * 10
    : -prediction.confidence * 5;
}
export function rank(
  seats: Seat[],
  assignments: Record<string, string>,
  all: Record<string, Prediction[]>,
  order: string[],
): Standing[] {
  const rows = seats.map((s) => {
    const locked = (all[s.id] || []).filter((p) => p.locked);
    const correct = locked.filter((p) => p.card === assignments[p.target]);
    const complete = locked.length === seats.length - 1;
    return {
      id: s.id,
      eligible: complete && !s.forfeited,
      score: locked.reduce(
        (sum, p) => sum + scorePrediction(p, assignments[p.target]),
        0,
      ),
      correct: correct.length,
      roundSum: correct.reduce((sum, p) => sum + p.round, 0),
      submitted: complete ? Math.max(...locked.map((p) => p.at)) : null,
      place: 0,
    };
  });
  rows.sort(
    (a, b) =>
      Number(b.eligible) - Number(a.eligible) ||
      b.score - a.score ||
      b.correct - a.correct ||
      a.roundSum - b.roundSum ||
      (a.submitted ?? Infinity) - (b.submitted ?? Infinity) ||
      order.indexOf(a.id) - order.indexOf(b.id),
  );
  return rows.map((s, i) => ({ ...s, place: i + 1 }));
}
