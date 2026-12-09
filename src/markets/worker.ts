import { readFileSync } from "node:fs";
import { randomInt } from "node:crypto";
import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
  SYSVAR_CLOCK_PUBKEY,
  VersionedTransaction,
} from "@solana/web3.js";
import { database, write, type Database } from "../live/db.ts";
import { digest, commitmentBody, tick, type LiveRoom } from "../live/engine.ts";
import { readRoom, record, refund, save } from "../live/service.ts";
import { requireRule } from "../live/types.ts";
import { checkedChain, funds, mint, spendableFunds } from "./chain.ts";
import { redemptionInstructions } from "./recycling.ts";
import {
  checkReservedFunding,
  priceCreation,
  requiredBudget,
  simulatePayerBalances,
} from "./budget.ts";
import {
  fetchMarkets,
  marketState,
  minOutput,
  quoteSwap,
} from "./official-helpers.ts";
import { preflightTicket, swapInstructions } from "./ticket.ts";
import { type Group, type MarketJob, type Observation } from "./model.ts";
import {
  nextUnsettledLeg,
  verifyGroupMapping,
  winningLeg,
} from "./settlement.ts";
import { continuousMarkets, fundingLimits } from "../live/formats.ts";
import {
  activeReservations,
  AwaitingConfirmation,
  checkAdmission,
  countAttempt,
  day,
  reserveDebit,
} from "./operations.ts";
import {
  reserveReviewDebit,
  reviewRequest,
  reviewTerms,
  validateReviewCost,
} from "./review.ts";
const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const uid = () => randomInt(2 ** 47);
type Chain = Awaited<ReturnType<typeof checkedChain>>;
export async function putJob(db: Database, j: MarketJob) {
  await db.execute({
    sql: "INSERT INTO markets VALUES(?,?,?,?,?) ON CONFLICT(match) DO UPDATE SET state=excluded.state,body=excluded.body,updated=excluded.updated",
    args: [j.match, j.code, j.phase, JSON.stringify(j), Date.now()],
  });
}
export async function marketWork(code: string, leaseToken?: string) {
  const db = await database();
  const { connection, client, now } = await checkedChain();
  const path = process.env.INFER_BUILDER_KEYFILE;
  requireRule(path, "Builder key file is unconfigured.", 503);
  const builder = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))),
  );
  const authority = builder.publicKey;
  const room = await readRoom(db, code),
    g = room.game!;
  const review = process.env.INFER_LOCAL_REVIEW === "1";
  const limits = fundingLimits();
  async function fence(tx: Database) {
    if (!leaseToken) return;
    const renewed = await tx.execute({
      sql: "UPDATE operations SET value=json_set(value,'$.until',?) WHERE key=? AND json_extract(value,'$.token')=? AND json_extract(value,'$.until')>?",
      args: [Date.now() + 180000, "lease/" + code, leaseToken, Date.now()],
    });
    requireRule(
      renewed.rowsAffected === 1,
      "Market worker lease expired.",
      409,
    );
  }
  if (review) {
    const request = await reviewRequest(db);
    requireRule(
      request?.match === g.id &&
        request.code === code &&
        room.engineering &&
        room.mode === "arena" &&
        room.size === 2 &&
        authority.toBase58() === reviewTerms.builder,
      "This match has no local review allocation.",
      403,
    );
  }
  const saved = (
    await db.execute({
      sql: "SELECT body FROM markets WHERE match=?",
      args: [g.id],
    })
  ).rows[0];
  let j: MarketJob;
  if (saved) j = JSON.parse(String(saved.body));
  else {
    const continuous =
      continuousMarkets() || (!!room.marketDeadline && !review);
    if (
      room.marketDeadline &&
      now > room.marketDeadline - limits.minimumWindow
    ) {
      await write(async (tx) => {
        await fence(tx);
        const fresh = await readRoom(tx, code);
        const existing = await tx.execute({
          sql: "SELECT 1 FROM markets WHERE match=?",
          args: [g.id],
        });
        requireRule(
          fresh.game?.id === g.id &&
            fresh.status === "preparing" &&
            !existing.rows.length,
          "Existing market job must resume.",
          409,
        );
        fresh.status = "lobby";
        fresh.marketStatus = "Funding window elapsed before any transaction.";
        await save(tx, fresh, Date.now());
      });
      return;
    }
    if (continuous)
      requireRule(
        process.env.INFER_MARKETS === "1" &&
          process.env.INFER_MARKET_MODE === "continuous",
        "Market funding is disabled.",
        503,
      );
    const seed = Number(process.env.INFER_SEED_USDC || 10),
      legs = g.mapping.reduce((s, m) => s + m.outcomes.length, 0),
      budget = limits.legs;
    requireRule(
      Number.isSafeInteger(seed) && seed > 0 && seed <= 1000 && legs <= budget,
      "Market exceeds configured funding budget.",
      503,
    );
    const balance = await funds(connection, authority);
    await write((tx) =>
      tx.execute({
        sql: "INSERT OR REPLACE INTO operations VALUES('funding',?)",
        args: [
          JSON.stringify({
            ...balance,
            at: Date.now(),
            builder: authority.toBase58(),
            legs,
            seed,
          }),
        ],
      }),
    );
    requireRule(
      BigInt(balance.usdcRaw) >= BigInt(seed * legs) * BigInt(1000000),
      "Builder funding requires " + seed * legs + " mock USDC.",
      503,
    );
    const priced = await priceCreation(
      { connection, client, now },
      authority,
      seed,
      g.mapping.map((group) => group.outcomes.length),
    );
    const required = requiredBudget(priced, g.mapping.length, legs);
    if (review)
      validateReviewCost(
        authority.toBase58(),
        seed,
        g.mapping.map((m) => m.outcomes.length),
        required.total,
      );
    requireRule(
      required.shortfall === 0,
      "Builder needs " + required.shortfall + " more devnet lamports.",
      503,
    );
    const groups: Group[] = g.mapping.map((mapping) => {
      const numericId = uid();
      return {
        ...mapping,
        numericId,
        address: client.groupPda(numericId).toBase58(),
        legs: mapping.outcomes.map((key) => {
          const lid = uid();
          return {
            key,
            numericId: lid,
            address: client.marketPda(lid).toBase58(),
            label:
              g.cards.find((c) => c.id === key)?.name ||
              room.seats.find((s) => s.id === key)!.name,
          };
        }),
      };
    });
    // The program fixes endTs at initialization. Reserve preparation time separately.
    const minimumWindow = review
      ? reviewTerms.windowSeconds
      : room.marketDeadline
        ? limits.minimumWindow
        : 360;
    const recycle =
      continuous &&
      room.mode === "arena" &&
      process.env.INFER_RECYCLE_SETTLED_LP === "1";
    j = {
      match: g.id,
      createdAt: Date.now(),
      continuous,
      ...(recycle && {
        recycling: { feePerLeg: priced.fee, skipped: [], complete: false },
      }),
      budget: {
        lamports:
          required.total +
          (recycle ? legs * priced.fee : 0) +
          (review ? reviewTerms.recovery : continuous ? limits.recovery : 0),
        usdcRaw: String(BigInt(required.mockUSDC) * BigInt(1000000)),
      },
      code,
      commitment: g.commitment,
      builder: authority.toBase58(),
      phase: "COMMITTING",
      seed,
      minimumWindow,
      end:
        room.marketDeadline ??
        now + minimumWindow + Math.max(review ? 600 : 120, legs * 16 + 30),
      groups,
      sigs: {},
      lastObservation: 0,
      error: null,
    };
    await write(async (tx) => {
      await fence(tx);
      if (review)
        requireRule(
          (await reviewRequest(tx))?.match === j.match,
          "Local review is on hold.",
          409,
        );
      const current = await readRoom(tx, code);
      requireRule(
        current.status === "preparing" && current.game?.id === g.id,
        "Preparation was withdrawn.",
        409,
      );
      const existing = (
        await tx.execute(
          "SELECT match,json_extract(body,'$.budget') budget FROM markets WHERE state NOT IN ('CLAIMABLE','CANCELLED','FAILED')",
        )
      ).rows;
      requireRule(
        !existing.some((e) => e.match === g.id),
        "Existing market job must resume.",
        409,
      );
      requireRule(
        existing.length < limits.funded && existing.every((e) => e.budget),
        "Market capacity is reserved.",
        503,
      );
      const reservations = await activeReservations(tx);
      if (continuous) {
        await checkAdmission(tx, j, Date.now());
        reservations.push({ lamports: limits.reserve, usdcRaw: "1000000" });
      }
      // Read after the journal reservation snapshot. An older balance could include
      // lamports whose confirmed debit was just released by a different worker.
      const latest = await (continuous ? spendableFunds : funds)(
        connection,
        authority,
      );
      checkReservedFunding(latest, j.budget!, reservations);
      const used = (
        await tx.execute({
          sql: "SELECT COUNT(*) n FROM markets WHERE COALESCE(json_extract(body,'$.createdAt'),updated)>=?",
          args: [
            continuous ? Date.now() - day : Math.floor(Date.now() / day) * day,
          ],
        })
      ).rows[0];
      requireRule(
        Number(used.n) < limits.daily,
        "Daily market budget reached.",
        503,
      );
      await putJob(tx, j);
    });
  }
  requireRule(
    j.builder === authority.toBase58() &&
      j.match === g.id &&
      j.code === code &&
      j.commitment === g.commitment,
    "Market commitment or builder differs from the saved match.",
    503,
  );
  verifyGroupMapping(g.mapping, j.groups);
  const persist = () =>
    write(async (tx) => {
      await fence(tx);
      await putJob(tx, j);
    });
  async function recoverSettlementReceipt(key: string) {
    if (j.sigs[key]) return;
    const row = (
      await db.execute({
        sql: "SELECT value FROM operations WHERE key=?",
        args: ["tx/" + g.id + "/" + key],
      })
    ).rows[0];
    if (!row) return; // A permissionless crank may have settled this leg.
    const { signature } = JSON.parse(String(row.value)) as {
      signature: string;
    };
    const status = (
      await connection.getSignatureStatuses([signature], {
        searchTransactionHistory: true,
      })
    ).value[0];
    requireRule(
      status &&
        !status.err &&
        ["confirmed", "finalized"].includes(status.confirmationStatus ?? ""),
      "Waiting for the recorded settlement signature.",
      503,
    );
    j.sigs[key] = signature;
    await persist();
  }
  const manifest = j.groups.map((x) => [
    x.id,
    x.address,
    x.legs.map((y) => [y.key, y.address]),
  ]);
  const memo =
    "Infer-IQ v1 " +
    g.id +
    " " +
    g.commitment +
    " " +
    digest(manifest) +
    " " +
    j.end;
  async function verifyMemo() {
    const tx = await connection.getParsedTransaction(j.sigs.commitment, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    return (
      !!tx &&
      !tx.meta?.err &&
      tx.transaction.message.accountKeys.some(
        (k) => k.signer && k.pubkey.equals(authority),
      ) &&
      tx.transaction.message.instructions.some(
        (ix) =>
          ix.programId.equals(MEMO) && "parsed" in ix && ix.parsed === memo,
      )
    );
  }
  // Persist a signed transaction BEFORE broadcast. A retry rebroadcasts the same bytes until expiry.
  async function send(key: string, ix: TransactionInstruction[]) {
    const tag = "tx/" + g.id + "/" + key;
    const old = (
      await db.execute({
        sql: "SELECT value FROM operations WHERE key=?",
        args: [tag],
      })
    ).rows[0];
    let pending: {
      raw: string;
      signature: string;
      blockhash: string;
      height: number;
      broadcastAt?: number;
    };
    if (old) pending = JSON.parse(String(old.value));
    else {
      requireRule(
        ix.length > 0,
        "Missing instructions for a new transaction.",
        503,
      );
      const bh = await connection.getLatestBlockhash("confirmed");
      const tx = new Transaction({
        feePayer: authority,
        blockhash: bh.blockhash,
        lastValidBlockHeight: bh.lastValidBlockHeight,
      }).add(...ix);
      let debit = 0;
      if (review || j.continuous) {
        const {before, after} = await simulatePayerBalances(
          connection,
          new VersionedTransaction(tx.compileMessage()),
        );
        requireRule(
          after < before || key.startsWith("lp/"),
          "Builder debit could not be verified.",
          503,
        );
        debit = Math.max(
          before - after,
          key.startsWith("lp/") ? j.recycling!.feePerLeg : 0,
        );
        if (j.continuous && !key.startsWith("settle/"))
          requireRule(
            after >= limits.reserve,
            "Builder reserve must be protected.",
            503,
          );
      }
      tx.sign(builder);
      const bs58 = (await import("bs58")).default;
      pending = {
        raw: tx.serialize().toString("base64"),
        signature: bs58.encode(tx.signature!),
        blockhash: bh.blockhash,
        height: bh.lastValidBlockHeight,
      };
      await write(async (t) => {
        await fence(t);
        if (j.continuous) {
          await countAttempt(t, "attempt/" + g.id + "/" + key, limits.attempts);
          await reserveDebit(t, j, pending.signature, key, debit, Date.now());
        }
        if (review) await reserveReviewDebit(t, g.id, pending.signature, debit);
        await t.execute({
          sql: "INSERT INTO operations VALUES(?,?)",
          args: [tag, JSON.stringify(pending)],
        });
      });
    }
    const status = (
      await connection.getSignatureStatuses([pending.signature], {
        searchTransactionHistory: true,
      })
    ).value[0];
    if (
      status?.err ||
      (!status &&
        (await connection.getBlockHeight("finalized")) > pending.height)
    ) {
      let fee = 0;
      if (
        j.continuous &&
        !status &&
        (j.groups.some((group) => group.id === key) ||
          j.groups.some((group) => group.legs.some((l) => l.address === key)))
      ) {
        const address =
          j.groups.find((group) => group.id === key)?.address ?? key;
        requireRule(
          !(await connection.getAccountInfo(
            new PublicKey(address),
            "finalized",
          )),
          "Existing funded account requires signature reconciliation.",
          503,
        );
      }
      if ((review || j.continuous) && status?.err) {
        const failed = await connection.getTransaction(pending.signature, {
          commitment: "finalized",
          maxSupportedTransactionVersion: 0,
        });
        requireRule(
          failed?.meta?.err,
          "Waiting for finalized review fee.",
          503,
        );
        fee = failed.meta.fee;
      }
      await write(async (t) => {
        await fence(t);
        if (j.continuous)
          await t.execute({
            sql: "UPDATE operations SET value=json_set(value,'$.lamports',?,'$.usdc',0,'$.failed',1) WHERE key=?",
            args: [fee, "market-debit/" + g.id + "/" + pending.signature],
          });
        if (review)
          await t.execute({
            sql: "UPDATE operations SET value=? WHERE key=?",
            args: [
              String(fee),
              "review-cost/" + g.id + "/" + pending.signature,
            ],
          });
        await t.execute({
          sql: "DELETE FROM operations WHERE key=? AND json_extract(value,'$.signature')=?",
          args: [tag, pending.signature],
        });
      });
      throw Error(
        "Previous transaction failed or expired; rechecking accounts.",
      );
    }
    if (
      status?.confirmationStatus !== "confirmed" &&
      status?.confirmationStatus !== "finalized"
    ) {
      if (
        j.continuous &&
        (status ||
          (pending.broadcastAt && Date.now() - pending.broadcastAt < 20000))
      )
        throw new AwaitingConfirmation();
      await write(async (t) => {
        await fence(t);
        if (j.continuous) {
          await countAttempt(
            t,
            "broadcast/" + pending.signature,
            limits.attempts,
          );
          await t.execute({
            sql: "UPDATE operations SET value=json_set(value,'$.broadcastAt',?) WHERE key=? AND json_extract(value,'$.signature')=?",
            args: [Date.now(), tag, pending.signature],
          });
        }
      });
      await connection.sendRawTransaction(Buffer.from(pending.raw, "base64"), {
        maxRetries: j.continuous ? 0 : 2,
        preflightCommitment: "confirmed",
      });
      if (j.continuous) throw new AwaitingConfirmation();
      const result = await connection.confirmTransaction(
        {
          signature: pending.signature,
          blockhash: pending.blockhash,
          lastValidBlockHeight: pending.height,
        },
        "confirmed",
      );
      requireRule(!result.value.err, "Devnet transaction failed.", 503);
    }
    j.sigs[key] = pending.signature;
    await persist();
  }
  const cu = ComputeBudgetProgram.setComputeUnitLimit({ units: 1200000 });
  // Adopt settled arena jobs under the existing lease and preserve their signed journals.
  if (process.env.INFER_RECYCLE_SETTLED_LP === "1" && j.phase === "CLAIMABLE" &&
      j.continuous && !j.recycling && j.budget && room.mode === "arena" && !room.engineering) {
    const bh = await connection.getLatestBlockhash("finalized");
    const message = new Transaction({ feePayer: authority, recentBlockhash: bh.blockhash }).add(cu).compileMessage();
    const fee = (await connection.getFeeForMessage(message)).value;
    requireRule(fee !== null && fee > 0 && fee <= 10000, "Unverified LP recovery fee.", 503);
    j.recycling = {complete: false, skipped: [], feePerLeg: fee};
    j.budget.lamports += fee * j.groups.reduce((sum, group) => sum + group.legs.length, 0);
    await persist();
  }
  if (j.phase === "CLAIMABLE" && j.recycling && !j.recycling.complete) {
    for (const leg of j.groups.flatMap((group) => group.legs)) {
      const key = "lp/" + leg.address;
      if (j.sigs[key] || j.recycling.skipped.includes(leg.address)) continue;
      const old = (
        await db.execute({
          sql: "SELECT 1 FROM operations WHERE key=?",
          args: ["tx/" + j.match + "/" + key],
        })
      ).rows[0];
      if (old) await send(key, []);
      else {
        const ix = await redemptionInstructions(
          { client, connection, now },
          authority,
          new PublicKey(leg.address),
        );
        if (ix) await send(key, ix);
        else {
          j.recycling.skipped.push(leg.address);
          await persist();
        }
      }
      return;
    }
    const signatures = Object.entries(j.sigs)
      .filter(([key]) => key.startsWith("lp/"))
      .map(([, sig]) => sig);
    if (signatures.length) {
      const status = await connection.getSignatureStatuses(signatures, {
        searchTransactionHistory: true,
      });
      requireRule(
        status.value.every(
          (s) => s && !s.err && s.confirmationStatus === "finalized",
        ),
        "Waiting for finalized builder LP redemption.",
        503,
      );
    }
    j.recycling.complete = true;
    await persist();
    return;
  }
  if (
    j.continuous &&
    ["COMMITTING", "INITIALIZING", "READY"].includes(j.phase) &&
    now > j.end - (j.minimumWindow ?? 360)
  ) {
    const prefix = "tx/" + g.id + "/";
    const pending = (
      await db.execute({
        sql: "SELECT key,json_extract(value,'$.signature') signature,json_extract(value,'$.height') height FROM operations WHERE key GLOB ?",
        args: [prefix + "*"],
      })
    ).rows.filter((row) => !j.sigs[String(row.key).slice(prefix.length)]);
    for (const row of pending) {
      const key = String(row.key).slice(prefix.length),
        sig = String(row.signature);
      const status = (
        await connection.getSignatureStatuses([sig], {
          searchTransactionHistory: true,
        })
      ).value[0];
      if (
        status &&
        !status.err &&
        ["confirmed", "finalized"].includes(status.confirmationStatus ?? "")
      )
        j.sigs[key] = sig;
      else if (
        !status?.err &&
        (status ||
          (await connection.getBlockHeight("finalized")) <= Number(row.height))
      )
        throw new AwaitingConfirmation();
      else if (!status && key !== "commitment") {
        const address =
          j.groups.find((group) => group.id === key)?.address ?? key;
        requireRule(
          !(await connection.getAccountInfo(
            new PublicKey(address),
            "finalized",
          )),
          "Funded account requires signature reconciliation.",
          503,
        );
      }
    }
    j.phase = "CANCELLING";
    j.error = "Preparation missed the fixed opening window.";
    await persist();
    return;
  }
  if (!j.sigs.commitment && j.phase !== "CANCELLING") {
    await send("commitment", [
      new TransactionInstruction({
        programId: MEMO,
        keys: [{ pubkey: authority, isSigner: true, isWritable: false }],
        data: Buffer.from(memo),
      }),
    ]);
    j.phase = "INITIALIZING";
    await persist();
    return;
  }
  // Older journals wrote READY and the room's start atomically, then OPEN separately.
  if (j.phase === "READY" && room.status === "playing") j.phase = "OPEN";
  if (["COMMITTING", "INITIALIZING", "READY"].includes(j.phase)) {
    if (now > j.end - (j.minimumWindow ?? 360)) {
      j.phase = "CANCELLING";
      j.error = "Preparation missed the opening deadline.";
      await persist();
      return;
    }
    const samples: {
      market: PublicKey;
      account: Parameters<typeof quoteSwap>[0];
    }[] = [];
    for (const group of j.groups) {
      const groupPk = new PublicKey(group.address);
      if (!j.sigs[group.id]) {
        await send(group.id, [
          cu,
          await client.ix.initializeGroupMarket({
            authority,
            groupId: group.numericId,
            endTs: j.end,
            name: ("Infer-IQ " + code + " " + group.id).slice(0, 60),
            legCount: group.legs.length,
          }),
        ]);
        return;
      }
      for (const [i, leg] of group.legs.entries()) {
        if (j.sigs[leg.address]) continue;
        const market = new PublicKey(leg.address);
        await send(leg.address, [
          cu,
          await client.ix.initializeMarket({
            authority,
            marketId: leg.numericId,
            endTs: j.end,
            name: leg.label.slice(0, 55),
            initialPriceBps: Math.floor(10000 / group.legs.length),
          }),
          await client.ix.depositLiquidity({
            signer: authority,
            market,
            amount: j.seed * 1000000,
          }),
          await client.ix.attachLegToGroup({
            authority,
            group: groupPk,
            market,
            legIndex: i,
          }),
        ]);
        return;
      }
    }
    for (const group of j.groups) {
      const groupPk = new PublicKey(group.address);
      const header = await client.fetchGroup(groupPk);
      const accts = await fetchMarkets(
        client,
        group.legs.map((l) => new PublicKey(l.address)),
      );
      requireRule(
        header &&
          !header.resolved &&
          header.legCount === group.legs.length &&
          header.authority.equals(authority) &&
          header.endTs.toNumber() === j.end &&
          accts.every(
            (m, i) =>
              m &&
              !m.resolved &&
              m.group.equals(groupPk) &&
              m.authority.equals(authority) &&
              m.collateralMint.equals(mint) &&
              m.endTs.toNumber() === j.end &&
              !m.totalLpShares.isZero() &&
              m.startTs.toNumber() <= now &&
              minOutput(quoteSwap(m, "usdcToYes", 1000000, now)) > 0 &&
              minOutput(quoteSwap(m, "usdcToNo", 1000000, now)) > 0 &&
              header.legs[i].toBase58() === group.legs[i].address,
          ),
        "Onchain readiness check failed.",
        503,
      );
      if (review || j.continuous)
        samples.push({
          market: new PublicKey(group.legs[0].address),
          account: accts[0]!,
        });
    }
    if (j.continuous)
      requireRule(
        await verifyMemo(),
        "Onchain commitment verification pending.",
        503,
      );
    // Simulate a one-mock-USDC buy in each funded group before publishing the match.
    for (const { market, account } of samples) {
      const trader = review ? new PublicKey(reviewTerms.trader) : authority;
      const minimum = minOutput(quoteSwap(account, "usdcToYes", 1000000, now));
      const instructions = await swapInstructions(
        client,
        trader,
        market,
        account,
        "usdcToYes",
        1000000,
        minimum,
      );
      await preflightTicket(connection, trader, instructions);
    }
    // Store a real opening sample from the same RPC bank as the chain clock.
    // Large custom configurations can span multiple batches with distinct timestamps.
    const opening:Observation[] = [];
    const addresses = j.groups.flatMap((group) =>
      group.legs.map((l) => new PublicKey(l.address)),
    );
    for (let i = 0; i < addresses.length; i += 90) {
      const batch = addresses.slice(i, i + 90),
        [clock, ...accounts] = await connection.getMultipleAccountsInfo(
          [SYSVAR_CLOCK_PUBKEY, ...batch],
          "confirmed",
        );
      requireRule(
        clock &&
          accounts.every((a) => a?.owner.equals(client.program.programId)),
        "Opening observation unavailable.",
        503,
      );
      const at = Number(clock.data.readBigInt64LE(32));
      for (const [index, account] of accounts.entries()) {
        const m = client.program.coder.accounts.decode("market", account!.data);
        requireRule(
          !m.resolved &&
            m.endTs.toNumber() === j.end &&
            m.authority.equals(authority) &&
            m.collateralMint.equals(mint),
          "Opening market differs from the funded outcome.",
          503,
        );
        const state = marketState(m, at);
        opening.push({
          market: batch[index].toBase58(),
          at,
          price: state.price,
          liquidity: state.lEff / 1000000,
        });
      }
    }
    const verifiedAt = opening.at(-1)!.at;
    if (verifiedAt > j.end - (j.minimumWindow ?? 360)) {
      j.phase = "CANCELLING";
      j.error = "Insufficient time after liquidity verification.";
      await persist();
      return;
    }
    j.openedAt = verifiedAt;
    j.phase = "OPEN";
    await write(async (tx) => {
      await fence(tx);
      const fresh = await readRoom(tx, code);
      requireRule(
        fresh.game?.id === j.match && fresh.game.commitment === j.commitment,
        "Market commitment differs from the prepared room.",
        503,
      );
      fresh.game.start = (j.end - 300) * 1000;
      fresh.status = "playing";
      fresh.marketStatus = "Ready";
      await save(tx, fresh, Date.now());
      for (const p of opening)
        await tx.execute({
          sql: "INSERT OR IGNORE INTO observations VALUES(?,?,?,?,?)",
          args: [j.match, p.market, p.at * 1000, p.price, p.liquidity],
        });
      j.lastObservation = verifiedAt;
      await putJob(tx, j);
    });
    return;
  }
  if (j.phase === "OPEN" || j.phase === "LIVE") {
    if (now < j.end) {
      j.phase = now < j.end - 300 ? "OPEN" : "LIVE";
      const interval = j.continuous ? 15 : 12;
      if (now - j.lastObservation >= interval) {
        await observe({ connection, client, now }, j);
        j.lastObservation = now;
        await persist();
      }
      if (j.continuous)
        return {
          nextCheck:
            1000 *
            Math.max(
              1,
              Math.min(j.end - now, j.lastObservation + interval - now),
            ),
        };
      return;
    }
    j.phase = "CLOSED";
    await persist();
  }
  if (j.phase === "CLOSED" || j.phase === "VERIFYING") {
    requireRule(now >= j.end, "Waiting for the onchain trading deadline.", 503);
    if (j.phase === "CLOSED") {
      j.phase = "VERIFYING";
      await persist();
    }
    const memoOkay = await verifyMemo();
    requireRule(
      memoOkay &&
        digest(g.cards) === g.poolDigest &&
        digest(
          commitmentBody(
            g.id,
            g.poolDigest,
            room.seats.map((s) => s.id),
            g.assignments,
            g.order,
            g.mapping,
            g.salt,
          ),
        ) === j.commitment,
      "Commitment mismatch. Settlement held.",
      503,
    );
    await write(async (tx) => {
      await fence(tx);
      const fresh = await readRoom(tx, code);
      fresh.game!.chainClosed = true;
      tick(fresh, now * 1000);
      requireRule(fresh.game!.result, "Waiting for completed match.", 503);
      j.phase = fresh.game!.result.winner ? "RESOLVING" : "CANCELLING";
      await save(tx, fresh, Date.now());
      await record(tx, fresh, Date.now());
      await putJob(tx, j);
    });
  }
  if (j.phase === "RESOLVING" || j.phase === "CANCELLING") {
    if (now < j.end) return;
    const cancel = j.phase === "CANCELLING",
      result = (await readRoom(db, code)).game!.result;
    for (const group of j.groups) {
      const address = new PublicKey(group.address),
        header = await client.fetchGroup(address);
      if (!header) {
        requireRule(cancel, "Missing group.", 503);
        continue;
      }
      const winner = cancel ? -1 : winningLeg(group, result!);
      if (!header.resolved) {
        await send("settle/" + group.id, [
          cu,
          cancel
            ? await client.ix.cancelGroupMarket({ authority, group: address })
            : await client.ix.resolveGroup({
                authority,
                group: address,
                winningLeg: winner,
              }),
        ]);
        return true;
      }
      requireRule(
        header.winningLeg === (cancel ? 255 : winner),
        "Unexpected group resolution.",
        503,
      );
      await recoverSettlementReceipt("settle/" + group.id);
      const accounts = await fetchMarkets(
        client,
        group.legs.map((l) => new PublicKey(l.address)),
      );
      const next = nextUnsettledLeg(accounts, winner);
      for (const [i, leg] of group.legs.entries())
        if (accounts[i]?.resolved)
          await recoverSettlementReceipt("settle/" + leg.address);
      if (next !== null) {
        const leg = group.legs[next];
        await send("settle/" + leg.address, [
          cu,
          await client.ix.resolveGroupLeg({
            group: address,
            market: new PublicKey(leg.address),
            legIndex: next,
          }),
        ]);
        return true;
      }
    }
    if (j.continuous) {
      // Permissionless leg cranks may have no local signature. Verify the resulting
      // accounts at finalized commitment before publishing redemption availability.
      for (const group of j.groups) {
        const keys = [group.address, ...group.legs.map((l) => l.address)].map(
          (address) => new PublicKey(address),
        );
        const [header, ...legs] = await connection.getMultipleAccountsInfo(
          keys,
          "finalized",
        );
        if (!header && cancel && !j.sigs[group.id]) continue;
        requireRule(
          header && header.owner.equals(client.program.programId),
          "Waiting for finalized group settlement.",
          503,
        );
        const state = client.program.coder.accounts.decode(
          "groupMarket",
          header.data,
        );
        const winner = cancel ? -1 : winningLeg(group, result!);
        requireRule(
          state.resolved && state.winningLeg === (cancel ? 255 : winner),
          "Waiting for finalized group result.",
          503,
        );
        const decoded = legs.map((leg, i) => {
          if (!leg && cancel && !j.sigs[group.legs[i].address]) return null;
          requireRule(
            leg && leg.owner.equals(client.program.programId),
            "Waiting for finalized outcome account.",
            503,
          );
          return client.program.coder.accounts.decode("market", leg.data);
        });
        requireRule(
          nextUnsettledLeg(decoded, winner) === null,
          "Waiting for finalized outcome settlement.",
          503,
        );
      }
    }
    j.phase = cancel ? "CANCELLED" : "CLAIMABLE";
    await write(async (tx) => {
      await fence(tx);
      const fresh = await readRoom(tx, code);
      fresh.marketStatus = j.phase;
      if (cancel && fresh.status === "preparing") {
        await refund(tx, fresh);
        fresh.status = "lobby";
        fresh.game = null;
      }
      await save(tx, fresh, Date.now());
      await putJob(tx, j);
    });
  }
}
async function observe(chain: Chain, j: MarketJob) {
  const addresses = j.groups.flatMap((g) =>
    g.legs.map((l) => new PublicKey(l.address)),
  );
  for (let offset = 0; offset < addresses.length; offset += 80) {
    const batch = addresses.slice(offset, offset + 80),
      accounts = await fetchMarkets(chain.client, batch);
    await write(async (tx) => {
      for (const [i, m] of accounts.entries()) {
        if (!m) continue;
        const state = marketState(m, chain.now);
        await tx.execute({
          sql: "INSERT OR IGNORE INTO observations VALUES(?,?,?,?,?)",
          args: [
            j.match,
            batch[i].toBase58(),
            chain.now * 1000,
            state.price,
            state.lEff / 1000000,
          ],
        });
      }
    });
  }
}
