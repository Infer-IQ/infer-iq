import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  Connection,
  PublicKey,
  Keypair,
  Transaction,
  ComputeBudgetProgram,
  VersionedTransaction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { agents } from "../profiles.ts";
import {
  begin,
  makeRoom,
  makeSeat,
  marketsFor,
  tick,
  view,
} from "../engine.ts";
import { record } from "../service.ts";
import { write } from "../db.ts";
import { performanceSummary } from "../performance.ts";
import { positionPerformance } from "../../markets/performance.ts";
import {
  validateIntent,
  verifiedWalletSignature,
} from "../../markets/intent.ts";
import { DIRECTIONS, MINT, PROGRAM } from "../../markets/model.ts";
import { preflightTicket, swapInstructions } from "../../markets/ticket.ts";
import { nextUnsettledLeg } from "../../markets/settlement.ts";
import { claimOutstanding, redemptionReady } from "../../markets/claims.ts";
import { actor, emailVerify, guest, hash, sessionDigest } from "../accounts.ts";
process.env.INFER_DATABASE_URL = "file::memory:?cache=shared";

test("email verification limits guesses, consumes a single code and rotates the authenticated session", async () => {
  const account = await guest("review-auth");
  const request = (token: string) =>
    new Request("http://localhost", {
      headers: { cookie: "infer_session=" + token },
    });
  const current = request(account.token);
  const digest = sessionDigest(current);
  const email = "review@example.invalid";
  const insert = (expires: number) =>
    write((tx) =>
      tx.execute({
        sql: "INSERT OR REPLACE INTO email_codes VALUES(?,?,?,0)",
        args: [email, "fixture:" + hash("fixture123456"), expires],
      }),
    );
  const verify = (code: string) => emailVerify(email, code, account.id, digest);
  await insert(Date.now() - 1);
  await assert.rejects(verify("123456"), /expired or incorrect/i);
  await insert(Date.now() + 60000);
  for (let i = 0; i < 5; i++)
    await assert.rejects(verify("111111"), /expired or incorrect/i);
  await assert.rejects(verify("123456"), /expired or incorrect/i);
  await insert(Date.now() + 60000);
  const token = await verify("123456");
  assert.equal(await actor(current), null);
  assert.equal(await actor(request(token)), account.id);
  await assert.rejects(verify("123456"), /expired or incorrect/i);
});

test("a cranked leg becomes claimable only after both the book and its winning side are verified", () => {
  for (const phase of [
    "OPEN",
    "CLOSED",
    "VERIFYING",
    "RESOLVING",
    "CANCELLING",
  ])
    assert.equal(
      redemptionReady(phase, { resolved: true, winningSide: 1 }),
      false,
    );
  for (const phase of ["CLAIMABLE", "CANCELLED"]) {
    assert.equal(redemptionReady(phase, null), false);
    assert.equal(
      redemptionReady(phase, { resolved: false, winningSide: 1 }),
      false,
    );
    assert.equal(
      redemptionReady(phase, { resolved: true, winningSide: 0 }),
      false,
    );
    for (const winningSide of [1, 2])
      assert.equal(
        redemptionReady(phase, { resolved: true, winningSide }),
        true,
      );
  }
});
test("Claim All keeps each confirmation and resumes only outstanding positions after a partial result", async () => {
  const positions = ["first", "empty", "second"].map((address) => ({
    address,
    match: "review",
    claimable: address === "empty" ? "0" : "1",
  }));
  const confirmed: string[] = [];
  const record = (address: string, signature: string) => {
    positions.find((p) => p.address === address)!.claimable = "0";
    confirmed.push(signature);
  };
  const attempts: string[] = [];
  const redeem = async (p: { address: string }) => {
    attempts.push(p.address);
    if (attempts.length === 2) throw Error("Confirmation unavailable");
    return "receipt-" + p.address;
  };
  await assert.rejects(
    claimOutstanding(positions, undefined, redeem, record),
    /Confirmation unavailable/,
  );
  assert.deepEqual(confirmed, ["receipt-first"]);
  assert.equal(await claimOutstanding(positions, undefined, redeem, record), 1);
  assert.deepEqual(attempts, ["first", "second", "second"]);
  assert.deepEqual(confirmed, ["receipt-first", "receipt-second"]);
  assert.equal(await claimOutstanding(positions, "first", redeem, record), 0);
});

test("settlement resumes only outstanding legs and validates cancellation without a fabricated winner", () => {
  const no = { resolved: true, winningSide: 2 },
    yes = { resolved: true, winningSide: 1 },
    open = { resolved: false, winningSide: 0 };
  assert.equal(nextUnsettledLeg([no, open, no], 1), 1);
  assert.equal(nextUnsettledLeg([no, yes, no], 1), null);
  assert.equal(nextUnsettledLeg([null, no, open], -1), 2);
  assert.equal(nextUnsettledLeg([null, no, no], -1), null);
  assert.throws(() => nextUnsettledLeg([no, null, no], 1));
  assert.throws(() => nextUnsettledLeg([open, yes, no], -1));
});

test("practice compositions on both decks project one private card per seat; eligibility stays separate", () => {
  for (const pool of ["players", "clubs"] as const)
    for (const size of [2, 3, 4, 5])
      for (let humanCount = 1; humanCount <= size; humanCount++) {
        const r = makeRoom("review", makeSeat("h0", "Human"), size, pool);
        for (let i = 1; i < size; i++)
          r.seats.push({
            ...makeSeat(
              i < humanCount ? "h" + i : "bot-" + agents[i].id,
              "Seat " + i,
              i < humanCount ? null : agents[i].id,
            ),
            ready: true,
          });
        begin(r, 1000);
        assert.equal(r.game!.cards.length, size * 5);
        assert.equal(
          marketsFor(r, r.game!.cards, 1).length,
          Number(humanCount === size && size >= 3),
        );
        for (const seat of r.seats) {
          const m = view(r, seat.id, 1001).match!;
          assert.equal(m.own!.card, r.game!.assignments[seat.id]);
          assert.equal(m.result, null);
          assert.doesNotMatch(
            JSON.stringify(m),
            /"(?:salt|assignments|chainClosed)":/,
          );
        }
        assert.equal(view(r, "outside", 1001).match, null);
        assert.equal(view(r, null, 1001, true).match!.own, undefined);
        tick(r, 301001);
        assert.ok(r.game!.result);
        assert.ok(
          r
            .game!.result.standings.filter((s) => s.eligible)
            .every((s) => s.id.startsWith("bot-")),
        );
      }
});

test("autonomous roster, complete identity mappings and persisted statistics by cohort", async () => {
  for (const size of [2, 3, 4, 5]) {
    const r = makeRoom(
      "arena" + size,
      makeSeat("bot-" + agents[0].id, agents[0].name, agents[0].id),
      size,
      "clubs",
    );
    r.mode = "arena";
    for (const a of agents.slice(1, size))
      r.seats.push(makeSeat("bot-" + a.id, a.name, a.id));
    begin(r, 1000, true, size);
    assert.equal(r.game!.mapping.length, 1 + size);
    assert.ok(
      r.game!.mapping.slice(1).every((g) => g.outcomes.length === size * 5),
    );
    r.status = "playing";
    tick(r, 301001);
    assert.equal(r.game!.result, null);
    r.game!.chainClosed = true;
    tick(r, 301001);
    assert.ok(r.game!.result!.standings.every((s) => s.eligible));
    await write((tx) => record(tx, r, 301001));
  }
  const stats = await performanceSummary("IQ-01", "arena");
  assert.equal(stats.games, 4);
  assert.equal(stats.locks, 10);
  assert.equal(
    stats.confidence.reduce((n, p) => n + p.locks, 0),
    10,
  );
  assert.ok(stats.rating !== null);
  const duel = await performanceSummary("IQ-01", "arena", false, 2);
  assert.equal(duel.games, 1);
  assert.equal(duel.locks, 1);
  assert.ok([25, 50, 75, 100].includes(duel.avgConfidence!));
  assert.equal((await performanceSummary("IQ-01", "practice")).games, 0);
});

test("reconciled average-cost P&L includes exchanges, two-sided burns, fees and unknown basis", () => {
  const fill = (direction: string, units: string, output: string) => ({
    direction,
    units,
    output,
  });
  const buys = [
    fill("usdcToYes", "120", "240"),
    fill("usdcToNo", "100", "160"),
  ];
  assert.deepEqual(positionPerformance(buys, "240", "160", 0.5), {
    realized: "0",
    unrealized: "-20",
  });
  assert.deepEqual(
    positionPerformance(
      [...buys, fill("yesToUsdc", "120", "75")],
      "120",
      "160",
      0.5,
    ),
    { realized: "15", unrealized: "-20" },
  );
  assert.deepEqual(
    positionPerformance(
      [...buys, fill("yesToNo", "120", "80"), fill("claim", "240", "240")],
      "0",
      "0",
      1,
    ),
    { realized: "20", unrealized: "0" },
  );
  assert.deepEqual(positionPerformance(buys, "230", "160", 0.5), {
    realized: null,
    unrealized: null,
  });
});

test("pinned SDK unsigned tickets match the browser's reviewed six directions and claim", async () => {
  const { PmAmmClient } = createRequire(import.meta.url)(
    "@pm-amm/sdk",
  ) as typeof import("@pm-amm/sdk");
  const pk = new PublicKey(PROGRAM),
    mint = new PublicKey(MINT),
    owner = new PublicKey("4YWqm74QAAxLhe1QHyJGv4PSQJmAhhsg8NLH99sVXB9e"),
    builder = new PublicKey("Hk9Q71GVHUkcXiPMGbBueGxUF8ycfcfFYwecbpRH8kAx");
  const client = PmAmmClient.readOnly(
      new Connection("http://127.0.0.1:8899"),
      pk,
      mint,
    ),
    leg = client.marketPda(42);
  const make = () =>
    new Transaction({
      feePayer: owner,
      recentBlockhash: builder.toBase58(),
    }).add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
      createAssociatedTokenAccountIdempotentInstruction(
        owner,
        getAssociatedTokenAddressSync(mint, owner),
        owner,
        mint,
      ),
    );
  const q = { blockhash: builder.toBase58(), expected: 1000, minimum: 990 };
  for (const direction of DIRECTIONS) {
    const tx = new Transaction({
      feePayer: owner,
      recentBlockhash: q.blockhash,
    }).add(
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 0 }),
      ...(await swapInstructions(
        client,
        owner,
        leg,
        {
          authority: builder,
          yesMint: client.yesMint(leg),
          noMint: client.noMint(leg),
        },
        direction,
        100000,
        990,
      )),
    );
    const intent = {
      kind: "swap" as const,
      direction,
      amount: "0.1",
      slippage: 100,
    };
    validateIntent(tx, owner.toBase58(), leg.toBase58(), q, intent);
    assert.throws(() =>
      validateIntent(tx, owner.toBase58(), leg.toBase58(), q, {
        ...intent,
        amount: "0.2",
      }),
    );
  }
  const claim = make().add(
    await client.ix.claimWinnings({ signer: owner, market: leg }),
  );
  validateIntent(claim, owner.toBase58(), leg.toBase58(), q, { kind: "claim" });
  claim.add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1 }));
  assert.throws(() =>
    validateIntent(claim, owner.toBase58(), leg.toBase58(), q, {
      kind: "claim",
    }),
  );
});

test("the wallet proof accepts only the selected signer and the exact requested message", () => {
  const signer = Keypair.generate(),
    wallet = signer.publicKey.toBase58();
  const tx = new Transaction({
    feePayer: signer.publicKey,
    recentBlockhash: wallet,
  }).add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 0 }));
  const requested = tx.serializeMessage();
  assert.throws(() => verifiedWalletSignature(tx, requested, wallet));
  tx.sign(signer);
  assert.deepEqual(
    verifiedWalletSignature(tx, requested, wallet),
    tx.signature,
  );
  assert.throws(() => verifiedWalletSignature(tx, requested, PROGRAM));
  const invalid = Transaction.from(tx.serialize());
  invalid.signatures[0].signature![0] ^= 1;
  assert.throws(() => verifiedWalletSignature(invalid, requested, wallet));
  tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 30000 }));
  tx.sign(signer);
  assert.throws(() => verifiedWalletSignature(tx, requested, wallet));
});

test("wallet tickets simulate the exact unsigned message and refuse a failed execution", async () => {
  const owner = new PublicKey("7wsHjN7LQ2GMjDwHp6hZfJZRrPuAPAJAS22kWBxCnmHZ");
  const calls: string[] = [];
  let wire: VersionedTransaction | undefined,
    reject = false;
  const connection = new Connection("http://127.0.0.1:8899", {
    fetch: async (_url, init) => {
      const req = JSON.parse(String(init?.body));
      calls.push(req.method);
      let value;
      if (req.method === "getLatestBlockhash") {
        value = { blockhash: owner.toBase58(), lastValidBlockHeight: 900 };
      } else {
        assert.equal(req.method, "simulateTransaction");
        assert.equal(req.params[1].sigVerify, false);
        assert.equal(req.params[1].minContextSlot, 42);
        wire = VersionedTransaction.deserialize(
          Buffer.from(req.params[0], "base64"),
        );
        value = { err: reject ? "InsufficientFundsForFee" : null, logs: [] };
      }
      return new Response(
        JSON.stringify({
          jsonrpc: "2.0",
          id: req.id,
          result: { context: { slot: 42 }, value },
        }),
      );
    },
  });
  const instructions = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 300000 }),
  ];
  const ticket = await preflightTicket(connection, owner, instructions);
  assert.equal(ticket.slot, 42);
  assert.ok(wire);
  assert.deepEqual(
    Buffer.from(wire.message.serialize()),
    ticket.tx.serializeMessage(),
  );
  assert.ok(wire.signatures.every((sig) => sig.every((byte) => byte === 0)));
  reject = true;
  await assert.rejects(
    preflightTicket(connection, owner, instructions),
    /could not execute/,
  );
  assert.deepEqual(calls, [
    "getLatestBlockhash",
    "simulateTransaction",
    "getLatestBlockhash",
    "simulateTransaction",
  ]);
});
