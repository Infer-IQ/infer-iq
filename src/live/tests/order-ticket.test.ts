import assert from "node:assert/strict";
import test from "node:test";
import {
  amountProblem,
  fractionAmount,
  orderDirection,
  proposition,
  selectedGroup,
  sidePrice,
} from "../../markets/order.ts";
import { DIRECTIONS, type Group } from "../../markets/model.ts";

test("the consumer ticket exposes four collateral trades and keeps the SDK's two direct swaps", () => {
  assert.deepEqual(
    ["YES", "NO"].flatMap((s) =>
      (["Buy", "Sell"] as const).map((m) =>
        orderDirection(m, s as "YES" | "NO"),
      ),
    ),
    ["usdcToYes", "yesToUsdc", "usdcToNo", "noToUsdc"],
  );
  assert.deepEqual(DIRECTIONS.slice(-2), ["yesToNo", "noToYes"]);
  assert.equal(proposition("VELIQ"), "Will VELIQ win the match?");
  assert.equal(
    proposition("John Terry", "VELIQ"),
    "Does VELIQ hold John Terry?",
  );
});

test("indicative cents are specific to a single leg and missing observations stay undisplayed", () => {
  assert.equal(sidePrice(0.2145, "YES"), "21.45¢");
  assert.equal(sidePrice(0.2145, "NO"), "78.55¢");
  for (const bad of [undefined, NaN, Infinity, -0.01, 1.01])
    assert.equal(sidePrice(bad, "NO"), null);
  assert.equal(sidePrice(0, "YES"), "0¢");
});

test("collateral and inventory limits use exact six-decimal units including Max and small sell fractions", () => {
  assert.equal(fractionAmount("1111111", 25), "0.277777");
  assert.equal(fractionAmount("1111111", 50), "0.555555");
  assert.equal(fractionAmount("1111111", 75), "0.833333");
  assert.equal(fractionAmount("1111111", 100), "1.111111");
  assert.equal(fractionAmount("1", 25), "0");
  assert.equal(amountProblem("1.111111", "1111111", "Sell", "YES"), "");
  assert.match(
    amountProblem("1.111112", "1111111", "Sell", "NO"),
    /Not enough NO shares/,
  );
  assert.match(
    amountProblem("0.000001", "0", "Buy", "YES"),
    /Not enough mock USDC/,
  );
  for (const bad of [
    "0",
    "-1",
    "Infinity",
    "1e6",
    "0.0000001",
    "1,000",
    ".",
    "1.2.3",
  ])
    assert.notEqual(amountProblem(bad, null, "Buy", "YES"), "");
});

for (const n of [2, 3, 4, 5])
  test(`${n}-agent ticket keeps participants, candidate lists and featured groups scoped to the selection`, () => {
    const participants = Array.from({ length: n }, (_, i) => "agent-" + i);
    const candidates = Array.from(
      { length: n * 5 },
      (_, i) => "candidate-" + i,
    );
    function group(target: string | null, outcomes: string[]): Group {
      const id = target ?? "winner";
      return {
        id,
        target,
        outcomes,
        address: id,
        numericId: 1,
        legs: outcomes.map((key, i) => ({
          key,
          label: key,
          numericId: i,
          address: id + "/" + key,
        })),
      };
    }
    const groups = [
      group(null, participants),
      group(participants[0], candidates),
    ];
    assert.deepEqual(
      selectedGroup(groups, "winner", "")?.legs.map((l) => l.key),
      participants,
    );
    assert.deepEqual(
      selectedGroup(groups, "identity", participants[0])?.legs.map(
        (l) => l.key,
      ),
      candidates,
    );
    assert.equal(selectedGroup(groups, "identity", participants[1]), undefined);
    groups.push(group(participants[1], candidates));
    assert.equal(
      selectedGroup(groups, "identity", participants[1])!.legs.length,
      n * 5,
    );
    assert.notEqual(
      selectedGroup(groups, "identity", participants[0])!.legs[0].address,
      selectedGroup(groups, "identity", participants[1])!.legs[0].address,
    );
  });
