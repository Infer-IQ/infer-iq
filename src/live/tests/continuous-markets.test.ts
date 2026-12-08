import test from "node:test";
import assert from "node:assert/strict";
import { Connection, PublicKey, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { simulatePayerBalances } from "../../markets/budget.ts";
import { database, write } from "../db.ts";
import { schedule } from "../scheduler.ts";
import { readRoom } from "../service.ts";
import { ARENA_SIZES, continuousMarkets } from "../formats.ts";
import {
  activeReservations,
  checkAdmission,
  countAttempt,
  day,
  reserveDebit,
} from "../../markets/operations.ts";
import {
  marketHref,
  watchHref,
  watchMarketState,
  fundedGroup,
} from "../../markets/navigation.ts";
import { putJob } from "../../markets/worker.ts";
import type { MarketJob } from "../../markets/model.ts";
import { recoverableCollateral } from "../../markets/recycling.ts";

process.env.INFER_DATABASE_URL = "file::memory:?cache=shared";
test("concurrent treasury activity cannot change the simulated transaction's reserved debit", async t => {
  const rpc = new Connection("http://127.0.0.1:8899");
  const payer = PublicKey.default;
  const tx = new VersionedTransaction(new TransactionMessage({
    payerKey: payer, recentBlockhash: payer.toBase58(), instructions: [],
  }).compileToV0Message());
  const account = {lamports: 95000, owner: payer.toBase58(), executable: false, data: ["", "base64"]};
  const result: {preBalances?: number[]; postBalances?: number[]} = {preBalances: [100000], postBalances: [95000]};
  const reading = {context: {slot: 12}, value: 70000};
  t.mock.method(rpc, "simulateTransaction", async () => ({
    context: {slot: 11}, value: {err: null, logs: [], accounts: [account], ...result},
  }));
  const read = t.mock.method(rpc, "getBalanceAndContext", async () => reading);
  assert.deepEqual(await simulatePayerBalances(rpc, tx), {before: 100000, after: 95000});
  assert.equal(read.mock.callCount(), 0);
  result.postBalances = [70000];
  await assert.rejects(simulatePayerBalances(rpc, tx), /Inconsistent payer balance/);
  delete result.preBalances;
  delete result.postBalances;
  await assert.rejects(simulatePayerBalances(rpc, tx), /same-slot/);
  reading.context.slot = 11;
  reading.value = 100000;
  assert.deepEqual(await simulatePayerBalances(rpc, tx), {before: 100000, after: 95000});
});
test("LP recycling requires an exact builder gain and preserves every external winning share", () => {
  assert.equal(recoverableCollateral(90, 97, 13, 6, 6), 7);
  assert.equal(recoverableCollateral(90, 90, 13, 13, 13), 0);
  assert.throws(() => recoverableCollateral(90, 97, 13, 5, 5), /winning share/);
  assert.throws(() => recoverableCollateral(90, 97, 13, 6, 7), /winning share/);
});
const t0 = Date.UTC(2026, 11, 7, 20);
function config() {
  Object.assign(process.env, {
    INFER_MARKET_MODE: "continuous",
    INFER_MARKETS: "1",
    INFER_LOCAL_REVIEW: "0",
    INFER_ARENA: "on",
    INFER_ACTIVE_BATTLES: "8",
    INFER_ACTIVE_FUNDED: "8",
    INFER_MAX_LEGS: "30",
    INFER_IDENTITY_GROUPS: "1",
    INFER_DAILY_MARKETS: "100",
    INFER_ROLLING_LAMPORT_CAP: "57000000000",
    INFER_ROLLING_MOCK_USDC_CAP: "21000",
  });
}
test("four staggered divisions admit independent successors during the preceding trading window and persist rotation across concurrent scheduler restarts", async () => {
  config();
  const db = await database(),
    matches = new Set(),
    commitments = new Set();
  for (let cycle = 0; cycle < 2; cycle++)
    for (const [i, size] of ARENA_SIZES.entries()) {
      const now = t0 + cycle * 3600000 + i * 900000;
      await Promise.all([
        schedule(now, [...ARENA_SIZES]),
        schedule(now, [...ARENA_SIZES]),
      ]);
      const pending = (
        await db.execute(
          "SELECT code FROM rooms WHERE status='preparing' AND NOT EXISTS (SELECT 1 FROM markets WHERE markets.code=rooms.code)",
        )
      ).rows;
      assert.equal(pending.length, 1);
      const room = await readRoom(db, String(pending[0].code)),
        game = room.game!;
      assert.equal(room.size, size);
      assert.equal(room.marketDeadline, now / 1000 + 4500);
      assert.equal(room.status, "preparing");
      assert.ok(!matches.has(game.id) && !commitments.has(game.commitment));
      matches.add(game.id);
      commitments.add(game.commitment);
      assert.deepEqual(
        game.mapping.map((m) => m.outcomes.length),
        [size, 5 * size],
      );
      const groups = game.mapping.map((m, i) => ({
        ...m,
        numericId: i,
        address: m.id,
        legs: m.outcomes.map((key, n) => ({
          key,
          numericId: n,
          label: key,
          address: game.id + "/" + m.id + n,
        })),
      }));
      const job: MarketJob = {
        code: room.code,
        match: game.id,
        commitment: game.commitment,
        builder: "fixture",
        end: room.marketDeadline!,
        seed: 10,
        createdAt: now,
        budget: { lamports: 100, usdcRaw: "10000000" },
        continuous: true,
        groups,
        phase: "OPEN",
        sigs: { commitment: "local" },
        lastObservation: 0,
        error: null,
      };
      await putJob(db, job);
      if (cycle) {
        const rows = (
          await db.execute({
            sql: "SELECT body FROM markets WHERE json_array_length(body,'$.groups[0].legs')=? ORDER BY json_extract(body,'$.end')",
            args: [size],
          })
        ).rows;
        assert.equal(rows.length, 2);
        assert.equal(JSON.parse(String(rows[0].body)).end - now / 1000, 900);
      }
    }
  await schedule(t0 + 7200000, [...ARENA_SIZES]);
  assert.equal((await db.execute("SELECT COUNT(*) n FROM rooms")).rows[0].n, 8);
  assert.equal(matches.size, 8);
});
test("a persisted pause, a zero budget or insufficient funding leaves existing markets and commitments intact", async () => {
  config();
  const db = await database();
  const before = (
    await db.execute("SELECT match,body FROM markets ORDER BY match")
  ).rows;
  const job = JSON.parse(String(before[0].body)) as MarketJob;
  await db.execute(
    "INSERT OR REPLACE INTO operations VALUES('market-admissions','paused')",
  );
  await assert.rejects(checkAdmission(db, job, t0), /paused/);
  await schedule(t0 + day, []);
  assert.deepEqual(
    (await db.execute("SELECT match,body FROM markets ORDER BY match")).rows,
    before,
  );
  await db.execute("DELETE FROM operations WHERE key='market-admissions'");
  await assert.rejects(checkAdmission(db, job, t0), /group capacity/);
  process.env.INFER_FUNDED_GROUP_LIMIT = "20";
  process.env.INFER_ROLLING_LAMPORT_CAP = "0";
  await assert.rejects(checkAdmission(db, job, t0 + day), /Rolling/);
  process.env.INFER_LOCAL_REVIEW = "1";
  assert.equal(continuousMarkets(), false);
});
test("rolling collateral and lamport reservations survive midnight, count signed debits once and release only confirmed leg expenditure", async () => {
  config();
  const db = await database();
  const j = JSON.parse(
    String((await db.execute("SELECT body FROM markets LIMIT 1")).rows[0].body),
  ) as MarketJob;
  const leg = j.groups[0].legs[0].address,
    midnight = t0 + 4 * 3600000;
  await write((tx) =>
    reserveDebit(tx, j, "recorded", leg, 13, midnight - 1000),
  );
  assert.equal(
    (await activeReservations(db)).reduce((s, r) => s + r.lamports, 0),
    800,
  );
  j.sigs[leg] = "recorded";
  await putJob(db, j);
  const outstanding = await activeReservations(db);
  assert.ok(outstanding.some((r) => r.lamports === 87 && r.usdcRaw === "0"));
  process.env.INFER_ROLLING_MOCK_USDC_CAP = "10";
  await assert.rejects(
    write((tx) =>
      reserveDebit(
        tx,
        j,
        "second",
        j.groups[0].legs[1].address,
        13,
        midnight + 1,
      ),
    ),
    /Rolling/,
  );
  await write((tx) =>
    reserveDebit(tx, j, "settlement", "settle/winner", 5, midnight + 2),
  );
  await assert.rejects(
    write((tx) =>
      reserveDebit(tx, j, "over", "settle/other", 100, midnight + 3),
    ),
    /exhausted/,
  );
  await write((tx) => reserveDebit(tx, j, "later", leg, 13, midnight + day));
  await write((tx) => countAttempt(tx, "test-attempt", 1));
  await assert.rejects(
    write((tx) => countAttempt(tx, "test-attempt", 1)),
    /retry limit/,
  );
});
test("watch links retain exact match, group and outcome while activation follows funding, freshness, lock and settlement", () => {
  const job = { phase: "OPEN" as const, end: 100, openedAt: 20 };
  assert.equal(watchMarketState(job, true, 99000, true), "Trading open");
  assert.equal(watchMarketState(job, true, 100000, true), "Market closed");
  assert.equal(watchMarketState(job, false, 99000, true), "Preparing markets");
  assert.equal(
    watchMarketState(job, true, 99000, false),
    "Checking trading status",
  );
  assert.equal(
    watchMarketState({ ...job, phase: "RESOLVING" }, true, 99000, true),
    "Settling on Solana",
  );
  assert.equal(
    watchMarketState({ ...job, phase: "CLAIMABLE" }, true, 99000, true),
    "Settled",
  );
  for (const s of ARENA_SIZES) {
    const match = "battle-" + s,
      group = "identity-bot-IQ-04",
      outcome = "solana" + s;
    const url = new URL(
      watchHref("room" + s, match, group, outcome),
      "http://localhost",
    );
    assert.equal(url.searchParams.get("match"), match);
    assert.equal(
      marketHref(
        match,
        url.searchParams.get("group")!,
        url.searchParams.get("outcome")!,
      ),
      "/markets/" + match + "?group=" + group + "&outcome=" + outcome,
    );
  }
  const g = {
    id: "winner",
    target: null,
    address: "header",
    numericId: 1,
    outcomes: ["a"],
    legs: [{ key: "a", label: "A", address: "leg", numericId: 2 }],
  };
  assert.equal(
    fundedGroup({ sigs: { commitment: "s", winner: "s" } }, g),
    false,
  );
  assert.equal(
    fundedGroup({ sigs: { commitment: "s", winner: "s", leg: "s" } }, g),
    true,
  );
});
