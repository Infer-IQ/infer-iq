export type PricePoint = {
  at: number;
  price: number;
  liquidity: number;
  volumeRaw: number;
};
export type HistoryPage = {
  match: string;
  market: string;
  points: PricePoint[];
  more: boolean;
};

// The cursor is a real observation timestamp. Ties prefer the earlier sample.
export function atOrBefore(points: readonly PricePoint[], time: number) {
  let lo = 0,
    hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid].at <= time) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}
export function nearestObservation(
  points: readonly PricePoint[],
  time: number,
) {
  const i = atOrBefore(points, time);
  if (i < 0) return points.length ? 0 : -1;
  return i + 1 < points.length && points[i + 1].at - time < time - points[i].at
    ? i + 1
    : i;
}
// Keep first, last and both extrema in each horizontal bucket. Inspection always
// uses the full record. Separate paths preserve gaps in sampling.
export function priceSegments(
  points: readonly PricePoint[],
  start: number,
  end: number,
  columns = 240,
) {
  const paths: PricePoint[][] = [];
  let segment: PricePoint[] = [],
    bucket: PricePoint[] = [],
    lastBucket = -1;
  const flush = () => {
    if (!bucket.length) return;
    let low = bucket[0],
      high = bucket[0];
    for (const p of bucket) {
      if (p.price < low.price) low = p;
      if (p.price > high.price) high = p;
    }
    segment.push(
      ...Array.from(
        new Set([bucket[0], low, high, bucket[bucket.length - 1]]),
      ).sort((a, b) => a.at - b.at),
    );
    bucket = [];
  };
  for (const [i, p] of points.entries()) {
    if (i && p.at - points[i - 1].at > 90000) {
      flush();
      paths.push(segment);
      segment = [];
    }
    const column = Math.floor(
      ((p.at - start) / Math.max(1, end - start)) * columns,
    );
    if (column !== lastBucket) flush();
    bucket.push(p);
    lastBucket = column;
  }
  flush();
  if (segment.length) paths.push(segment);
  return paths;
}
