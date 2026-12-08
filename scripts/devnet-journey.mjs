import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
} from "@solana/spl-token";
import bs58 from "bs58";
import { checkedChain, mint } from "../src/markets/chain.ts";
import { quote, receipt, portfolio } from "../src/markets/trading.ts";
import { priceCreation, requiredBudget } from "../src/markets/budget.ts";
import { marketWork } from "../src/markets/worker.ts";
import { database, write } from "../src/live/db.ts";
import {
  addAgent,
  makeRoom,
  makeSeat,
  begin,
  shuffled,
  view,
} from "../src/live/engine.ts";
import { agents } from "../src/live/profiles.ts";
import { save, readRoom, advance, newCode } from "../src/live/service.ts";
process.env.INFER_ENGINEERING = "1";
process.env.INFER_DAILY_MARKETS ||= "2";
process.env.INFER_BUILDER_KEYFILE ||= ".infer-iq/devnet-builder.json";
const kind = process.argv.includes("--identity") ? "identity" : "winner";
const file = ".infer-iq/engineering-" + kind + ".json",
  qa = ".infer-iq/devnet-qa-trader.json";
const builder = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(readFileSync(process.env.INFER_BUILDER_KEYFILE))),
);
const state = existsSync(file)
  ? JSON.parse(readFileSync(file))
  : { code: newCode(), match: null, actions: {}, pending: {} };
const persist = () => {
  writeFileSync(file + ".tmp", JSON.stringify(state, null, 2));
  renameSync(file + ".tmp", file);
};
const { connection } = await checkedChain();
if (!state.match) {
  // The room code is durable before a room or transaction can be created.
  persist();
  const db = await database();
  const existing = (
    await db.execute({
      sql: "SELECT body FROM rooms WHERE code=?",
      args: [state.code],
    })
  ).rows[0];
  if (existing) {
    const room = JSON.parse(existing.body);
    if (
      !room.engineering ||
      !room.game?.mapping.some((m) =>
        kind === "identity" ? m.target !== null : m.target === null,
      )
    )
      throw Error("The checkpoint does not match this engineering room.");
    state.match = room.game.id;
    persist();
  }
}
if (!state.match) {
  const prices = await priceCreation(
    await checkedChain(),
    builder.publicKey,
    10,
  );
  const required = requiredBudget(prices, 1, kind === "identity" ? 15 : 3);
  if (required.shortfall)
    throw Error(
      "Funding shortfall " +
        required.shortfall +
        " lamports before trader costs.",
    );
  const agent = shuffled(agents)[0],
    room = makeRoom(
      state.code,
      makeSeat("bot-" + agent.id, agent.name, agent.id),
      3,
      "players",
    );
  room.mode = "arena";
  room.engineering = true;
  while (room.seats.length < 3) addAgent(room);
  begin(
    room,
    Date.now(),
    true,
    kind === "identity" ? 1 : 0,
    kind === "identity",
  );
  state.budget = { ...required, slot: prices.slot, balance: prices.balance };
  console.log(
    "Funded budget (lamports)",
    required.total,
    "mock USDC",
    required.mockUSDC,
  );
  state.match = room.game.id;
  await write((tx) => save(tx, room, Date.now()));
  persist();
}
if (!existsSync(qa))
  writeFileSync(qa, JSON.stringify([...Keypair.generate().secretKey]), {
    flag: "wx",
    mode: 0o600,
  });
const trader = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(readFileSync(qa))),
);
async function send(key, signer, build) {
  if (state.actions[key]) return state.actions[key];
  let p = state.pending[key];
  if (!p) {
    const { tx, height } = await build();
    tx.sign(signer);
    p = {
      raw: tx.serialize().toString("base64"),
      signature: bs58.encode(tx.signature),
      blockhash: tx.recentBlockhash,
      height,
    };
    state.pending[key] = p;
    persist();
  }
  const status = (
    await connection.getSignatureStatuses([p.signature], {
      searchTransactionHistory: true,
    })
  ).value[0];
  if (
    status?.err ||
    (!status && (await connection.getBlockHeight("finalized")) > p.height)
  ) {
    (state.retired ??= []).push({
      key,
      signature: p.signature,
      reason: status?.err ? "failed" : "expired without landing",
    });
    delete state.pending[key];
    persist();
    throw Error(key + " failed or expired");
  }
  if (!status || status.confirmationStatus === "processed") {
    await connection.sendRawTransaction(Buffer.from(p.raw, "base64"), {
      maxRetries: 2,
      preflightCommitment: "confirmed",
    });
    const result = await connection.confirmTransaction(
      {
        signature: p.signature,
        blockhash: p.blockhash,
        lastValidBlockHeight: p.height,
      },
      "confirmed",
    );
    if (result.value.err) throw Error(key + " failed onchain");
  }
  state.actions[key] = p.signature;
  delete state.pending[key];
  persist();
  console.log(key, p.signature);
  return p.signature;
}
if (
  !state.actions.fund &&
  kind === "identity" &&
  existsSync(".infer-iq/engineering-winner.json")
) {
  const saved = JSON.parse(readFileSync(".infer-iq/engineering-winner.json"));
  const sig = saved.actions?.fund;
  if (sig) {
    const status = (
      await connection.getSignatureStatuses([sig], {
        searchTransactionHistory: true,
      })
    ).value[0];
    if (!status || status.err || status.confirmationStatus !== "finalized")
      throw Error("Prior trader funding requires reconciliation.");
    state.actions.fund = sig;
    persist();
  }
}
if (!state.actions.fund) {
  await send("fund", builder, async () => {
    const block = await connection.getLatestBlockhash();
    const dest = getAssociatedTokenAddressSync(mint, trader.publicKey);
    const tx = new Transaction({
      feePayer: builder.publicKey,
      blockhash: block.blockhash,
      lastValidBlockHeight: block.lastValidBlockHeight,
    }).add(
      SystemProgram.transfer({
        fromPubkey: builder.publicKey,
        toPubkey: trader.publicKey,
        lamports: 8000000,
      }),
      createAssociatedTokenAccountIdempotentInstruction(
        builder.publicKey,
        dest,
        trader.publicKey,
        mint,
      ),
      createTransferCheckedInstruction(
        getAssociatedTokenAddressSync(mint, builder.publicKey),
        mint,
        dest,
        builder.publicKey,
        2000000,
        6,
      ),
    );
    return { tx, height: block.lastValidBlockHeight };
  });
}
console.log("Engineering match", state.code, state.match);
async function transact(key, action, leg) {
  const sig = await send(key, trader, async () => {
    const q = await quote("engineering-spectator", {
      ...action,
      match: state.match,
      leg,
      wallet: trader.publicKey.toBase58(),
      slippage: 100,
    });
    return {
      tx: Transaction.from(Buffer.from(q.raw, "base64")),
      height: q.height,
    };
  });
  await receipt({ match: state.match, leg, signature: sig });
}
let lastPhase = "",
  failures = 0;
for (;;) {
  try {
    await marketWork(state.code);
    const db = await database(),
      r = (
        await db.execute({
          sql: "SELECT body FROM markets WHERE match=?",
          args: [state.match],
        })
      ).rows[0];
    if (!r) throw Error("Preparation missing");
    const j = JSON.parse(r.body);
    if (lastPhase !== j.phase) {
      console.log("Phase", j.phase);
      lastPhase = j.phase;
    }
    const publicRoom = await write(async (tx) => {
      const room = await readRoom(tx, state.code);
      await advance(tx, room, Date.now());
      return view(room, null, Date.now(), true);
    });
    const match = publicRoom.match;
    const sample = match.result
      ? "disclosed"
      : match.phase === "playing"
        ? "round-" + match.round
        : match.phase;
    if (kind === "identity" && !state.disclosure?.[sample]) {
      const chain = await checkedChain();
      if (
        match.own ||
        (!match.result &&
          ["assignments", "salt", "predictions", "locked", "intel"].some(
            (key) => key in match,
          )) ||
        (match.result && chain.now < j.end)
      )
        throw Error("Unexpected spectator disclosure.");
      (state.disclosure ??= {})[sample] = {
        chainTime: chain.now,
        slot: await connection.getSlot("confirmed"),
        publicClues: match.history.length,
        resultVisible: !!match.result,
      };
      persist();
    }
    const leg = j.groups.find((g) =>
      kind === "identity" ? g.target !== null : g.target === null,
    ).legs[0].address;
    if (
      ["OPEN", "LIVE"].includes(j.phase) &&
      Date.now() / 1000 > j.end - 359 &&
      Date.now() / 1000 < j.end - 3
    ) {
      const swaps =
        kind === "identity"
          ? [
              ["usdcToYes", "0.10"],
              ["usdcToNo", "0.10"],
            ]
          : [
              ["usdcToYes", "0.25"],
              ["usdcToNo", "0.25"],
              ["yesToUsdc", "0.03"],
              ["noToUsdc", "0.02"],
              ["yesToNo", "0.01"],
              ["noToYes", "0.01"],
            ];
      for (const [direction, amount] of swaps) {
        if (!state.actions[direction] || !state.indexed?.[direction]) {
          await transact(direction, { type: "swap", direction, amount }, leg);
          (state.indexed ??= {})[direction] = true;
          persist();
        }
      }
    }
    if (j.phase === "CLAIMABLE") {
      if (
        !state.actions.claim ||
        (kind === "identity" && !state.indexed?.claim)
      ) {
        await transact("claim", { type: "claim" }, leg);
        (state.indexed ??= {}).claim = true;
        persist();
      }
      const proof = {
        cluster: "devnet",
        engineering: true,
        code: state.code,
        match: state.match,
        builder: builder.publicKey.toBase58(),
        trader: trader.publicKey.toBase58(),
        end: j.end,
        groups: j.groups,
        commitment: j.commitment,
        protocolTransactions: j.sigs,
        testTransactions: state.actions,
        positionsAfterClaim: (await portfolio(trader.publicKey.toBase58()))
          .positions,
        ...(kind === "identity"
          ? {
              budget: state.budget,
              disclosure: state.disclosure,
              gameReceipt: publicRoom,
            }
          : {}),
      };
      mkdirSync("docs/review", { recursive: true });
      writeFileSync(
        "docs/review/devnet-" + kind + ".json",
        JSON.stringify(proof, null, 2) + "\n",
      );
      console.log("Verified settlement and redemption", state.code);
      break;
    }
    if (j.phase === "CANCELLED") throw Error("Fixture cancelled");
    failures = 0;
    await new Promise((r) =>
      setTimeout(r, ["OPEN", "LIVE"].includes(j.phase) ? 4200 : 250),
    );
  } catch (e) {
    console.error("Test step:", e.message);
    if (++failures >= 3) throw e;
    await new Promise((r) => setTimeout(r, 3000));
  }
}
