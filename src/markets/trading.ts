import { presentRoom } from "../live/public-clues.ts";
import {
  ComputeBudgetProgram,
  PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { database } from "../live/db.ts";
import { readRoom } from "../live/service.ts";
import { view } from "../live/engine.ts";
import { requireRule, type RoomView } from "../live/types.ts";
import { checkedChain, funds, mint, program, protocolDao } from "./chain.ts";
import {
  ensureTokenAccount,
  preflightTicket,
  swapInstructions,
} from "./ticket.ts";
import { positionPerformance, type Fill } from "./performance.ts";
import { redemptionReady } from "./claims.ts";
import { fundedGroup } from "./navigation.ts";
import type { HistoryPage } from "./history.ts";
import {
  fetchMarkets,
  marketState,
  minOutput,
  quoteSwap,
} from "./official-helpers.ts";
import {
  DIRECTIONS,
  rawUnits,
  tradingOpen,
  type Direction,
  type MarketJob,
} from "./model.ts";
export async function job(match: string) {
  const row = (
    await (
      await database()
    ).execute({ sql: "SELECT body FROM markets WHERE match=?", args: [match] })
  ).rows[0];
  requireRule(row, "No market has been initialized for this match.", 404);
  return JSON.parse(String(row.body)) as MarketJob;
}
const collateralVolume = `CASE WHEN direction IN ('usdcToYes','usdcToNo') THEN CAST(units AS INTEGER)
 WHEN direction IN ('yesToUsdc','noToUsdc') THEN CAST(output AS INTEGER) ELSE 0 END`;
export async function priceHistory(
  match: string,
  market: string,
  after: number,
): Promise<HistoryPage> {
  requireRule(
    Number.isSafeInteger(after) && after >= 0,
    "Invalid observation cursor.",
  );
  const j = await job(match);
  requireRule(
    j.groups.some((g) => g.legs.some((l) => l.address === market)),
    "Outcome does not belong to this market.",
    404,
  );
  const db = await database(),
    batch = 2048;
  const rows = (
    await db.execute({
      sql: "SELECT at,price,liquidity FROM observations WHERE match=? AND market=? AND at>? ORDER BY at LIMIT ?",
      args: [match, market, after, batch + 1],
    })
  ).rows;
  const shown = rows.slice(0, batch);
  if (!shown.length) return { match, market, points: [], more: false };
  const [prior, fills] = await Promise.all([
    after
      ? db.execute({
          sql:
            "SELECT SUM(" +
            collateralVolume +
            ") volume FROM trade_receipts WHERE match=? AND market=? AND at<=?",
          args: [match, market, after],
        })
      : null,
    db.execute({
      sql:
        "SELECT at,SUM(" +
        collateralVolume +
        ") volume FROM trade_receipts WHERE match=? AND market=? AND at>? AND at<=? GROUP BY at ORDER BY at",
      args: [match, market, after, Number(shown.at(-1)!.at)],
    }),
  ]);
  let index = 0,
    volume = Number(prior?.rows[0].volume ?? 0);
  const points = shown.map((p) => {
    const at = Number(p.at);
    while (index < fills.rows.length && Number(fills.rows[index].at) <= at)
      volume += Number(fills.rows[index++].volume);
    return {
      at,
      price: Number(p.price),
      liquidity: Number(p.liquidity),
      volumeRaw: volume,
    };
  });
  return { match, market, points, more: rows.length > batch };
}
export async function marketBook(match: string, includeRoom = false) {
  const db = await database();
  const row = (
    await db.execute({
      sql: "SELECT body,updated FROM markets WHERE match=?",
      args: [match],
    })
  ).rows[0];
  requireRule(row, "No market has been initialized for this match.", 404);
  const j = JSON.parse(String(row.body)) as MarketJob;
  const [prices, trades, volume, report] = await Promise.all([
    db.execute(
      j.continuous
        ? {
            // The chart pages exact history for its selected leg. Live book polls need
            // only the last observation per outcome, independent of exhibition duration.
            sql: `SELECT o.market,o.at,o.price,o.liquidity FROM json_each(?) l JOIN observations o
        ON o.match=? AND o.market=l.value AND o.at=(SELECT MAX(at) FROM observations WHERE match=? AND market=l.value) ORDER BY o.at`,
            args: [
              JSON.stringify(
                j.groups.flatMap((g) => g.legs.map((l) => l.address)),
              ),
              match,
              match,
            ],
          }
        : {
            sql: "SELECT market,at,price,liquidity FROM observations WHERE match=? ORDER BY at",
            args: [match],
          },
    ),
    db.execute({
      sql: "SELECT signature,market,owner,direction,units,output,fee,at,engineering FROM trade_receipts WHERE match=? ORDER BY at DESC LIMIT 80",
      args: [match],
    }),
    db.execute({
      sql:
        "SELECT market,SUM(" +
        collateralVolume +
        ") collateral FROM trade_receipts WHERE match=? GROUP BY market",
      args: [match],
    }),
    db.execute({ sql: "SELECT public FROM reports WHERE id=?", args: [match] }),
  ]);
  const saved: RoomView | null = report.rows[0]
    ? JSON.parse(String(report.rows[0].public))
    : null;
  const canReveal = [
    "RESOLVING",
    "CLAIMABLE",
    "CANCELLING",
    "CANCELLED",
  ].includes(j.phase);
  const archive =
    saved?.match?.id === match &&
    saved.code === j.code &&
    (!saved.match.result || canReveal)
      ? presentRoom(saved)
      : null;
  let publicRoom: RoomView | null = null;
  if (
    includeRoom &&
    !archive &&
    !["CLAIMABLE", "CANCELLED"].includes(j.phase)
  ) {
    const r = await readRoom(db, j.code);
    if (r.game?.id === match && (!r.game.result || canReveal))
      publicRoom = presentRoom(view(r, null, Date.now(), true));
  }
  return {
    job: j,
    revision: Number(row.updated),
    serverNow: Date.now(),
    observations: prices.rows,
    trades: trades.rows,
    collateral: Object.fromEntries(
      volume.rows.map((v) => [String(v.market), Number(v.collateral)]),
    ),
    archive,
    publicRoom,
  };
}
function address(value: unknown) {
  try {
    return new PublicKey(String(value));
  } catch {
    throw Error("Invalid devnet address.");
  }
}
export async function portfolio(wallet: unknown) {
  const owner = address(wallet),
    { connection, client, now } = await checkedChain(),
    db = await database();
  const rows = (
    await db.execute(
      "SELECT body FROM markets WHERE state NOT IN ('COMMITTING','FAILED') ORDER BY updated DESC",
    )
  ).rows;
  const [balances, tokens, history] = await Promise.all([
    funds(connection, owner),
    connection.getParsedTokenAccountsByOwner(owner, {
      programId: (await import("@solana/spl-token")).TOKEN_PROGRAM_ID,
    }),
    db.execute({
      sql: "SELECT signature,market,match,direction,units,output,at FROM trade_receipts WHERE owner=? ORDER BY at,rowid",
      args: [owner.toBase58()],
    }),
  ]);
  const amounts = new Map<string, bigint>();
  const tokenAccounts = new Map<string, string>();
  for (const t of tokens.value) {
    const info = t.account.data.parsed.info;
    if (info.state === "initialized")
      tokenAccounts.set(t.pubkey.toBase58(), info.tokenAmount.amount);
    amounts.set(
      info.mint,
      (amounts.get(info.mint) ?? BigInt(0)) + BigInt(info.tokenAmount.amount),
    );
  }
  const fills = new Map<string, Fill[]>();
  for (const t of history.rows) {
    const key = String(t.market),
      list = fills.get(key) ?? [];
    list.push({
      direction: String(t.direction),
      units: String(t.units),
      output: String(t.output),
    });
    fills.set(key, list);
  }
  const positions = [];
  for (const row of rows) {
    const j: MarketJob = JSON.parse(String(row.body));
    for (const g of j.groups)
      for (const leg of g.legs) {
        const pk = new PublicKey(leg.address),
          yesMint = client.yesMint(pk),
          noMint = client.noMint(pk),
          yes = String(amounts.get(yesMint.toBase58()) ?? BigInt(0)),
          no = String(amounts.get(noMint.toBase58()) ?? BigInt(0));
        if (yes !== "0" || no !== "0" || fills.has(leg.address))
          positions.push({
            match: j.match,
            phase: j.phase,
            group: g.id,
            label: leg.label,
            address: leg.address,
            yes,
            no,
            sellableYes:
              tokenAccounts.get(
                getAssociatedTokenAddressSync(yesMint, owner, true).toBase58(),
              ) ?? "0",
            sellableNo:
              tokenAccounts.get(
                getAssociatedTokenAddressSync(noMint, owner, true).toBase58(),
              ) ?? "0",
          });
      }
  }
  const result = [];
  for (let i = 0; i < positions.length; i += 80) {
    const batch = positions.slice(i, i + 80),
      markets = await fetchMarkets(
        client,
        batch.map((p) => new PublicKey(p.address)),
      );
    for (const [idx, p] of batch.entries()) {
      const m = markets[idx];
      const resolved = redemptionReady(p.phase, m);
      result.push({
        ...p,
        ...positionPerformance(
          fills.get(p.address) ?? [],
          p.yes,
          p.no,
          m ? marketState(m, now).price : null,
        ),
        resolved,
        claimable: resolved
          ? m!.winningSide === 1
            ? p.sellableYes
            : p.sellableNo
          : "0",
      });
    }
  }
  return {
    ...balances,
    owner: owner.toBase58(),
    positions: result.filter((p) => p.yes !== "0" || p.no !== "0"),
    closed: result.filter((p) => p.yes === "0" && p.no === "0"),
    history: history.rows
      .slice(-40)
      .reverse()
      .map((t) => ({
        signature: String(t.signature),
        match: String(t.match),
        direction: String(t.direction),
        units: String(t.units),
        output: String(t.output),
        at: Number(t.at),
      })),
  };
}
export async function quote(id: string, a: Record<string, unknown>) {
  const j = await job(String(a.match));
  requireRule(
    a.type === "swap" || a.type === "claim",
    "Unsupported market operation.",
  );
  if (a.type === "swap") {
    requireRule(["OPEN", "LIVE"].includes(j.phase), "Trading is closed.", 409);
    requireRule(
      j.groups.length && j.groups.every((g) => fundedGroup(j, g)),
      "Market funding is incomplete.",
      409,
    );
    const room = await readRoom(await database(), j.code);
    requireRule(
      room.game?.id === j.match && !room.seats.some((s) => s.id === id),
      "Participants cannot trade this match.",
      403,
    );
  }
  const owner = address(a.wallet),
    leg = j.groups.flatMap((g) => g.legs).find((l) => l.address === a.leg);
  requireRule(leg && j.sigs[leg.address], "This leg is unavailable.", 409);
  const market = new PublicKey(leg.address),
    { connection, client, now } = await checkedChain();
  const account = await client.fetchMarket(market);
  requireRule(
    account &&
      account.collateralMint.equals(mint) &&
      account.authority.toBase58() === j.builder &&
      account.endTs.toNumber() === j.end,
    "Market verification failed.",
    503,
  );
  let ix: TransactionInstruction[];
  let expected = 0,
    minimum = 0,
    fee = 0,
    impact = 0;
  if (a.type === "claim") {
    requireRule(
      redemptionReady(j.phase, account),
      "The market is awaiting settlement.",
      409,
    );
    const claimMint =
      account.winningSide === 1 ? account.yesMint : account.noMint;
    const winner = await connection.getAccountInfo(
      getAssociatedTokenAddressSync(claimMint, owner),
    );
    requireRule(
      winner && winner.data.readBigUInt64LE(64) > BigInt(0),
      "No winning shares to claim.",
      409,
    );
    ix = [
      ComputeBudgetProgram.setComputeUnitLimit({ units: 300000 }),
      ensureTokenAccount(owner, mint),
      await client.ix.claimWinnings({ signer: owner, market }),
    ];
    expected = Number(winner.data.readBigUInt64LE(64));
  } else {
    requireRule(
      tradingOpen(j, now) && !account.resolved,
      "Trading is closed.",
      409,
    );
    const direction = a.direction as Direction;
    requireRule(DIRECTIONS.includes(direction), "Unsupported direction.");
    const units = rawUnits(a.amount),
      slippage = Number(a.slippage ?? 100);
    requireRule(
      Number.isInteger(slippage) && slippage >= 1 && slippage <= 500,
      "Choose slippage from 0.01% to 5%.",
    );
    const q = quoteSwap(account, direction, units, now),
      price = marketState(account, now).price;
    expected = q.out;
    fee = q.fee;
    minimum = minOutput(q, slippage);
    requireRule(
      expected > 0 && minimum > 0 && Number.isSafeInteger(expected),
      "Amount too small or insufficient liquidity.",
    );
    const spot =
      direction === "usdcToYes"
        ? 1 / price
        : direction === "usdcToNo"
          ? 1 / (1 - price)
          : direction === "yesToUsdc"
            ? price
            : direction === "noToUsdc"
              ? 1 - price
              : direction === "yesToNo"
                ? price / (1 - price)
                : (1 - price) / price;
    impact = (1 - expected / units / spot) * 100;
    ix = await swapInstructions(
      client,
      owner,
      market,
      account,
      direction,
      units,
      minimum,
    );
  }
  const { tx, block: bh, slot } = await preflightTicket(connection, owner, ix);
  const networkFee = await connection.getFeeForMessage(
    tx.compileMessage(),
    "confirmed",
  );
  requireRule(
    networkFee.value !== null,
    "This quote expired. Request a new quote.",
    409,
  );
  const expires =
    Math.min(now + 45, a.type === "claim" ? Infinity : j.end) * 1000;
  requireRule(
    Date.now() < expires,
    "This quote expired during the devnet check. Request a fresh quote.",
    409,
  );
  return {
    raw: tx
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString("base64"),
    expected,
    minimum,
    fee,
    networkFeeLamports: networkFee.value,
    impact,
    blockhash: bh.blockhash,
    height: bh.lastValidBlockHeight,
    simulatedAtSlot: slot,
    expires,
    serverNow: Date.now(),
  };
}
export async function receipt(a: Record<string, unknown>) {
  const j = await job(String(a.match)),
    leg = j.groups.flatMap((g) => g.legs).find((l) => l.address === a.leg),
    sig = String(a.signature);
  requireRule(
    leg && /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(sig),
    "Transaction reference required.",
  );
  const { client, connection } = await checkedChain(),
    tx = await connection.getParsedTransaction(sig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
  requireRule(
    tx?.meta && !tx.meta.err,
    "Transaction awaits confirmation.",
    409,
  );
  const owner = tx.transaction.message.accountKeys[0];
  requireRule(owner.signer, "Missing transaction signer.");
  const protocolInstructions = tx.transaction.message.instructions.filter((i) =>
    i.programId.equals(program),
  );
  requireRule(
    protocolInstructions.length === 1,
    "Submit a single market operation per receipt.",
  );
  const ix = protocolInstructions.find(
    (i) =>
      "accounts" in i &&
      i.programId.equals(program) &&
      i.accounts.some((p) => p.toBase58() === leg.address),
  );
  requireRule(ix && "data" in ix, "No matching pm-AMM instruction.");
  const decoder = client.program.coder.instruction as unknown as {
    decode(v: string, format: string): { name: string } | null;
  };
  const name = decoder.decode(ix.data, "base58")?.name;
  requireRule(
    name === "swap" || name === "claimWinnings" || name === "claim_winnings",
    "Unsupported receipt.",
  );
  const market = new PublicKey(leg.address);
  const mintList = [mint, client.yesMint(market), client.noMint(market)].map(
    (p) => p.toBase58(),
  );
  const change = mintList.map((m) => {
    const amount = (l: typeof tx.meta.preTokenBalances) =>
      (l ?? [])
        .filter((t) => t.owner === owner.pubkey.toBase58() && t.mint === m)
        .reduce(
          (total, t) => total + BigInt(t.uiTokenAmount.amount),
          BigInt(0),
        );
    return (
      amount(tx.meta!.postTokenBalances) - amount(tx.meta!.preTokenBalances)
    );
  });
  // A claim can burn both outcome tokens. Only the winning side is redeemed.
  const from =
      name === "swap"
        ? change.findIndex((x) => x < BigInt(0))
        : ((await client.fetchMarket(market))?.winningSide ?? -1),
    to = change.findIndex((x) => x > BigInt(0));
  const names = ["usdc", "yes", "no"];
  requireRule(
    from !== -1 && to !== -1,
    "Unable to establish exact token flows.",
  );
  if (name !== "swap")
    requireRule(
      (from === 1 || from === 2) && to === 0 && -change[from] === change[0],
      "Claim amount does not match the winning shares burned.",
    );
  const dir =
    name === "swap"
      ? names[from] + "To" + names[to][0].toUpperCase() + names[to].slice(1)
      : "claim";
  const destinations = new Set(
    [protocolDao, new PublicKey(j.builder)].map((k) =>
      getAssociatedTokenAddressSync(mint, k, true).toBase58(),
    ),
  );
  const transfers = tx.meta.innerInstructions?.find(
    (group) => group.index === tx.transaction.message.instructions.indexOf(ix),
  )?.instructions;
  let fee: string | null = null;
  if (dir === "claim" || (from !== 0 && to !== 0)) fee = "0";
  else if (transfers && owner.pubkey.toBase58() !== j.builder) {
    let total = BigInt(0);
    for (const transfer of transfers) {
      if (
        !("parsed" in transfer) ||
        transfer.program !== "spl-token" ||
        !["transfer", "transferChecked"].includes(transfer.parsed.type)
      )
        continue;
      const info = transfer.parsed.info;
      if (destinations.has(info.destination))
        total += BigInt(info.amount ?? info.tokenAmount.amount);
    }
    fee = String(total);
  }
  await (
    await database()
  ).execute({
    sql: `INSERT INTO trade_receipts VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(signature) DO UPDATE
      SET fee=COALESCE(trade_receipts.fee,excluded.fee), units=excluded.units, output=excluded.output
      WHERE trade_receipts.match=excluded.match AND trade_receipts.market=excluded.market
        AND (trade_receipts.fee IS NULL OR (trade_receipts.direction='claim' AND trade_receipts.units<>excluded.units))`,
    args: [
      sig,
      j.match,
      leg.address,
      owner.pubkey.toBase58(),
      dir,
      String(-change[from]),
      String(change[to]),
      fee,
      (tx.blockTime ?? 0) * 1000,
      Number(
        process.env.INFER_ENGINEERING === "1" ||
          owner.pubkey.toBase58() === j.builder,
      ),
    ],
  });
  return { signature: sig };
}
