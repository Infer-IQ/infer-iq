import { readFile } from "node:fs/promises";
import { digest, commitmentBody } from "../src/live/engine.ts";
import { RULES_VERSION } from "../src/live/types.ts";
import { rank } from "../src/live/scoring.ts";
import assert from "node:assert/strict";
import { checkedChain, mint } from "../src/markets/chain.ts";
import { fetchMarkets } from "../src/markets/official-helpers.ts";
import { PublicKey } from "@solana/web3.js";
const [source, bookSource] = process.argv.slice(2);
if (!source)
  throw Error(
    "Provide the receipt JSON path or URL, followed by optional market book JSON.",
  );
const read = async (v) =>
  /^https?:/.test(v)
    ? (await fetch(v)).json()
    : JSON.parse(await readFile(v, "utf8"));
const evidence = await read(source),
  room = evidence.gameReceipt ?? evidence,
  m = room.match,
  r = m?.result;
if (!r || r.rules !== RULES_VERSION)
  throw Error("Receipt or rules version unavailable.");
const pool = digest(m.cards),
  sum = digest(
    commitmentBody(
      m.id,
      pool,
      room.seats.map((s) => s.id),
      r.assignments,
      r.order,
      r.mapping,
      r.salt,
    ),
  );
if (sum !== m.commitment || pool !== r.poolDigest)
  throw Error("Commitment mismatch");
console.log("Assignment and pool hash verified", m.id);
if (r.locked) {
  assert.deepEqual(
    rank(room.seats, r.assignments, r.locked, r.order),
    r.standings,
  );
  assert.equal(r.winner, r.standings.find((s) => s.eligible)?.id ?? null);
  for (const p of Object.values(r.locked).flat()) {
    assert.ok(p.locked && p.at >= m.start && p.at < m.end);
    assert.equal(Math.floor((p.at - m.start) / 60000) + 1, p.round);
  }
  console.log("Locked submissions reproduce the published standings.");
}
if (bookSource || evidence.protocolTransactions) {
  const job = bookSource
      ? (await read(bookSource)).job
      : { ...evidence, sigs: evidence.protocolTransactions },
    { connection, client } = await checkedChain();
  const addresses = job.groups.map((x) => [
    x.id,
    x.address,
    x.legs.map((y) => [y.key, y.address]),
  ]);
  const text =
    "Infer-IQ v1 " + m.id + " " + sum + " " + digest(addresses) + " " + job.end;
  const tx = await connection.getParsedTransaction(job.sigs.commitment, {
    commitment: "finalized",
    maxSupportedTransactionVersion: 0,
  });
  if (
    !tx ||
    tx.blockTime == null ||
    tx.blockTime >= job.end - 360 ||
    tx.meta?.err ||
    !tx.transaction.message.accountKeys.some(
      (k) => k.signer && k.pubkey.toBase58() === job.builder,
    ) ||
    !tx.transaction.message.instructions.some(
      (i) =>
        i.programId.toBase58() ===
          "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr" && i.parsed === text,
    )
  )
    throw Error("Onchain commitment mismatch");
  assert.equal(job.end * 1000, m.end);
  assert.deepEqual(
    job.groups.map((g) => [g.id, g.target, g.legs.map((l) => l.key)]),
    r.mapping.map((g) => [g.id, g.target, g.outcomes]),
  );
  const allSigs = [
    ...new Set([
      ...Object.values(job.sigs),
      ...Object.values(evidence.testTransactions ?? {}),
    ]),
  ];
  for (let offset = 0; offset < allSigs.length; offset += 200) {
    const checked = await connection.getSignatureStatuses(
      allSigs.slice(offset, offset + 200),
      { searchTransactionHistory: true },
    );
    assert.ok(
      checked.value.every(
        (s) => s?.confirmationStatus === "finalized" && !s.err,
      ),
      "Awaiting finalized transaction history.",
    );
  }
  for (const group of job.groups) {
    const header = await client.fetchGroup(new PublicKey(group.address));
    const win = group.outcomes.indexOf(
      group.target ? r.assignments[group.target] : r.winner,
    );
    if (
      !header?.resolved ||
      header.endTs.toNumber() !== job.end ||
      header.winningLeg !== win ||
      !header.authority.equals(new PublicKey(job.builder))
    )
      throw Error("Group outcome mismatch");
    const accounts = await fetchMarkets(
      client,
      group.legs.map((l) => new PublicKey(l.address)),
    );
    for (const [i, l] of group.legs.entries()) {
      const leg = accounts[i];
      if (
        !leg?.resolved ||
        !leg.collateralMint.equals(mint) ||
        !leg.authority.equals(header.authority) ||
        header.legs[i].toBase58() !== l.address ||
        leg.winningSide !== (i === win ? 1 : 2) ||
        leg.endTs.toNumber() !== job.end ||
        leg.group.toBase58() !== group.address
      )
        throw Error("Leg mismatch");
    }
    console.log(
      group.id,
      group.legs.length,
      "settled legs, winning outcome",
      group.legs[win].label,
    );
  }
  if (evidence.testTransactions?.claim) {
    const claim = await connection.getParsedTransaction(
      evidence.testTransactions.claim,
      { commitment: "finalized", maxSupportedTransactionVersion: 0 },
    );
    assert.ok(claim?.meta && !claim.meta.err);
    const delta = (balances) =>
      Object.fromEntries(
        balances
          .filter((v) => v.owner === evidence.trader)
          .map((v) => [v.mint, BigInt(v.uiTokenAmount.amount)]),
      );
    const before = delta(claim.meta.preTokenBalances),
      after = delta(claim.meta.postTokenBalances);
    const gain =
      (after[mint.toBase58()] ?? 0n) - (before[mint.toBase58()] ?? 0n);
    const burns = Object.keys(before).filter(
      (k) => k !== mint.toBase58() && before[k] - (after[k] ?? 0n) === gain,
    );
    assert.ok(
      gain > 0n && burns.length === 1,
      "Expected winning shares redeemed one for one.",
    );
    const redeemable = job.groups.flatMap((g) =>
      g.legs.map((l) => {
        const pk = new PublicKey(l.address);
        return (
          l.key === (g.target ? r.assignments[g.target] : r.winner)
            ? client.yesMint(pk)
            : client.noMint(pk)
        ).toBase58();
      }),
    );
    assert.ok(
      redeemable.includes(burns[0]),
      "Burned mint must be the settled winning side.",
    );
    console.log(
      "Claim paid",
      String(gain),
      "raw mock USDC for the same quantity of winning shares.",
    );
  }
  console.log(allSigs.length, "distinct finalized signatures without errors.");
  console.log(
    "Finalized memo, group mapping, deadlines and leg settlement verified.",
  );
}
