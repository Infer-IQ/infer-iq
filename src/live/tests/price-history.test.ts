import assert from "node:assert/strict";
import test from "node:test";
import { database } from "../db.ts";
import {
  atOrBefore,
  nearestObservation,
  priceSegments,
  type PricePoint,
} from "../../markets/history.ts";
import { priceHistory } from "../../markets/trading.ts";
import { sidePrice } from "../../markets/order.ts";
const point = (at: number, price: number): PricePoint => ({
  at,
  price,
  liquidity: 10,
  volumeRaw: 0,
});
test("inspection selects only real observations and never moves a later price or private evidence back to a clue", () => {
  const points = [point(12000, 0.1), point(14000, 0.1), point(16000, 0.12)];
  assert.equal(atOrBefore(points, 11999), -1);
  assert.equal(atOrBefore(points, 15999), 1);
  assert.equal(atOrBefore(points, 16000), 2);
  assert.equal(nearestObservation(points, 15000), 1);
  assert.equal(nearestObservation(points, 15500), 2);
  assert.equal(sidePrice(points[2].price, "NO"), "88¢");
  assert.deepEqual(priceSegments([], 0, 500), []);
  assert.deepEqual(priceSegments(points.slice(0, 1), 10000, 20000), [
    [points[0]],
  ]);
});
test("flat series, real extrema and observation gaps survive bounded rendering", () => {
  const flat = Array.from({ length: 5000 }, (_, i) => point(i * 1000, 0.5));
  flat[11] = point(11000, 0.8);
  flat[19] = point(19000, 0.17);
  const sparse = point(9000000, 0.6);
  const segments = priceSegments([...flat, sparse], 0, 9000000, 120);
  assert.equal(segments.length, 2);
  assert.ok(segments[0].length <= 480);
  for (const i of [0, 11, 19, 4999]) assert.ok(segments[0].includes(flat[i]));
  assert.deepEqual(segments[1], [sparse]);
});
test("price pages scope exact samples and cumulative collateral volume to one match and outcome; claims and share exchanges are excluded", async () => {
  process.env.INFER_DATABASE_URL = "file::memory:?cache=shared";
  const db = await database();
  for (const match of ["A", "B"])
    await db.execute({
      sql: "INSERT INTO markets VALUES(?,?,?,?,?)",
      args: [
        match,
        match,
        "OPEN",
        JSON.stringify({
          match,
          groups: [{ legs: [{ address: match + "leg" }] }],
        }),
        0,
      ],
    });
  for (const [m, t, p] of [
    ["A", 10, 0.1],
    ["A", 20, 0.1],
    ["A", 30, 0.2],
    ["B", 20, 0.3],
  ] as const)
    await db.execute({
      sql: "INSERT INTO observations VALUES(?,?,?,?,?)",
      args: [m, m + "leg", t, p, 9],
    });
  for (const [n, dir, units, out, time] of [
    ["1", "usdcToYes", 5, 10, 12],
    ["2", "noToUsdc", 3, 2, 20],
    ["3", "claim", 8, 8, 24],
    ["4", "yesToNo", 8, 16, 28],
  ] as const)
    await db.execute({
      sql: "INSERT INTO trade_receipts VALUES(?,?,?,?,?,?,?,?,?,?)",
      args: [n, "A", "Aleg", "wallet", dir, units, out, 0, time, 0],
    });
  assert.deepEqual(
    (await priceHistory("A", "Aleg", 0)).points.map((p) => [p.at, p.volumeRaw]),
    [
      [10, 0],
      [20, 7],
      [30, 7],
    ],
  );
  assert.deepEqual(
    (await priceHistory("A", "Aleg", 20)).points.map((p) => p.volumeRaw),
    [7],
  );
  await assert.rejects(priceHistory("A", "Bleg", 0), /does not belong/);
  await assert.rejects(priceHistory("A", "Aleg", -1), /cursor/);
});
