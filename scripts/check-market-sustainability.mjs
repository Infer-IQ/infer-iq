// Read-only. This script accepts public account data, builds unsigned messages and only simulates.
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import {
  ComputeBudgetProgram,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { checkedChain, mint } from "../src/markets/chain.ts";
import { ensureTokenAccount } from "../src/markets/ticket.ts";
import {
  fetchMarkets,
  marketState,
  quoteSwap,
} from "../src/markets/official-helpers.ts";

const saved = JSON.parse(
  await readFile("docs/review/duel-6D3E194BE2-provisioning.json", "utf8"),
);
const { client, connection, now } = await checkedChain(),
  owner = new PublicKey(saved.authority);
const collateral = getAssociatedTokenAddressSync(mint, owner);
const cu = ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 });
const block = await connection.getLatestBlockhash("finalized");
let fee;
async function readRpc(action) {
  for (let i = 0; ; i++) {
    try {
      return await action();
    } catch (e) {
      if (i >= 4 || !String(e).includes("429")) throw e;
      await wait(3500 * 2 ** i);
    }
  }
}
async function simulate(ix, accounts) {
  const msg = new TransactionMessage({
    payerKey: owner,
    recentBlockhash: block.blockhash,
    instructions: [cu, ...ix],
  }).compileToV0Message();
  await wait(1600);
  const result = await readRpc(() =>
    connection.simulateTransaction(new VersionedTransaction(msg), {
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: "finalized",
      accounts: {
        encoding: "base64",
        addresses: accounts.map((k) => k.toBase58()),
      },
    }),
  );
  assert.equal(
    result.value.err,
    null,
    JSON.stringify({
      err: result.value.err,
      log: result.value.logs?.slice(-5),
    }),
  );
  fee ??= (await readRpc(() => connection.getFeeForMessage(msg))).value;
  return { slot: result.context.slot, accounts: result.value.accounts, fee };
}
const token = (a, offset = 64) =>
  a
    ? Number(
        (Buffer.isBuffer(a.data)
          ? a.data
          : Buffer.from(a.data[0], "base64")
        ).readBigUInt64LE(offset),
      )
    : 0;
const outcomes = saved.groups.flatMap((g) => g.legs),
  addresses = outcomes.map((l) => new PublicKey(l.market));
const previous = process.argv.includes("--depth-only")
  ? JSON.parse(
      await readFile("docs/review/continuous-market-simulations.json", "utf8"),
    )
  : null;
const markets = previous ? [] : await fetchMarkets(client, addresses),
  recovery = previous?.recovery ?? [];
for (const [index, market] of addresses.entries()) {
  if (previous) break;
  const m = markets[index];
  assert.ok(
    m?.resolved && m.authority.equals(owner) && m.collateralMint.equals(mint),
  );
  const yes = getAssociatedTokenAddressSync(m.yesMint, owner),
    no = getAssociatedTokenAddressSync(m.noMint, owner);
  const vault = new PublicKey(outcomes[index].vault),
    winning = m.winningSide === 1 ? m.yesMint : m.noMint;
  const keys = [
    collateral,
    vault,
    winning,
    client.lpPosition(market, owner),
    yes,
    no,
    owner,
  ];
  const before = await readRpc(() =>
    connection.getMultipleAccountsInfo(keys, "finalized"),
  );
  const sim = await simulate(
    [
      ensureTokenAccount(owner, m.yesMint),
      ensureTokenAccount(owner, m.noMint),
      await client.ix.claimLpResiduals({ signer: owner, market }),
      await client.ix.claimWinnings({ signer: owner, market }),
    ],
    keys,
  );
  const gain = token(sim.accounts[0]) - token(before[0]),
    left = token(sim.accounts[1]),
    outstanding = token(sim.accounts[2], 36);
  assert.equal(token(before[1]) - left, gain);
  assert.ok(left >= outstanding);
  recovery.push({
    market: market.toBase58(),
    slot: sim.slot,
    builderPreexistingWinningRaw: token(before[m.winningSide === 1 ? 4 : 5]),
    collateralReturnedRaw: gain,
    remainingVaultRaw: left,
    outstandingWinningRaw: outstanding,
    lpRentBefore: before[3]?.lamports,
    lpRentAfter: sim.accounts[3]?.lamports ?? 0,
    outcomeAtaRentBefore: before.slice(4, 6).map((a) => a?.lamports ?? 0),
    outcomeAtaRentAfter: sim.accounts.slice(4, 6).map((a) => a?.lamports ?? 0),
    netBuilderLamports: sim.accounts[6].lamports - before[6].lamports,
    fee: sim.fee,
  });
}
const depths = [];
for (const n of [2, 5, 10, 25]) {
  for (const seed of [10, 5, 2]) {
    const id = randomInt(2 ** 47),
      market = client.marketPda(id);
    const sim = await simulate(
      [
        await client.ix.initializeMarket({
          authority: owner,
          marketId: id,
          endTs: now + 4500,
          name: "Infer-IQ depth simulation",
          initialPriceBps: Math.floor(10000 / n),
        }),
        await client.ix.depositLiquidity({
          signer: owner,
          market,
          amount: seed * 1e6,
        }),
      ],
      [market],
    );
    const m = client.program.coder.accounts.decode(
      "market",
      Buffer.from(sim.accounts[0].data[0], "base64"),
    );
    for (const remaining of [1, 0.1]) {
      const t =
        m.endTs.toNumber() -
        Math.round(
          (m.endTs.toNumber() - m.lastAccrualTs.toNumber()) * remaining,
        );
      const p = marketState(m, t).price;
      const side = (direction, price) => {
        const loss = (u) => 1 - (quoteSwap(m, direction, u, t).out * price) / u;
        let lo = 0,
          hi = seed * 1e6;
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (loss(mid * 1000) <= 0.05) lo = mid;
          else hi = mid;
        }
        return {
          oneMockUsdcLossPct: +(100 * loss(1e6)).toFixed(3),
          maxMockUsdcAt5Pct: lo / 1000,
          searchBoundReached: lo === seed * 1e6 - 1,
        };
      };
      depths.push({
        outcomes: n,
        seed,
        remaining,
        slot: sim.slot,
        yes: side("usdcToYes", p),
        no: side("usdcToNo", 1 - p),
      });
    }
  }
}
const result = {
  at: new Date().toISOString(),
  method:
    "Unsigned finalized-state devnet simulations. No messages signed or broadcast.",
  match: saved.match,
  builder: saved.authority,
  recovery,
  depths,
};
await writeFile(
  "docs/review/continuous-market-simulations.json",
  JSON.stringify(result, null, 2) + "\n",
);
console.log(
  JSON.stringify({
    legs: recovery.length,
    recoveredMockUsdc:
      recovery.reduce((s, r) => s + r.collateralReturnedRaw, 0) / 1e6,
    depthScenarios: depths.length,
  }),
);
