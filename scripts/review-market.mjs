import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { PublicKey } from "@solana/web3.js";
import { database, write } from "../src/live/db.ts";
import { checkedChain, funds } from "../src/markets/chain.ts";
import {
  priceCreation,
  requiredBudget,
  checkReservedFunding,
} from "../src/markets/budget.ts";
import {
  heldReviewKey,
  holdUnfundedReview,
  queueReview,
  reviewRequest,
  reviewTerms,
  validateReviewCost,
} from "../src/markets/review.ts";

// This workstation's explicitly approved review. Only the local worker reads the signer.
const root = resolve(import.meta.dirname, "..");
process.chdir(root);
const file = ".infer-iq/live-review/rooms.db";
if (!existsSync(file)) throw Error("The local review database is unavailable.");
Object.assign(process.env, {
  INFER_DATABASE_URL: "file:" + file,
  INFER_DATABASE_TOKEN: "",
  INFER_LOCAL_REVIEW: "1",
  INFER_MARKETS: "0",
  INFER_ARENA: "on",
  INFER_ARENA_SIZE: "2",
  INFER_ACTIVE_BATTLES: "4",
  INFER_ACTIVE_FUNDED: "1",
  INFER_DAILY_MARKETS: "1",
  INFER_MAX_LEGS: "12",
  INFER_IDENTITY_GROUPS: "1",
  INFER_SEED_USDC: "10",
});
const [action = "--status", ...extra] = process.argv.slice(2);
if (
  extra.length ||
  !["--worker", "--ready", "--status", "--hold"].includes(action)
)
  throw Error("Use --status, --ready, --hold or --worker.");
if (action === "--worker") {
  process.env.INFER_BUILDER_KEYFILE = resolve(
    root,
    ".infer-iq/devnet-builder.json",
  );
  if (!existsSync(process.env.INFER_BUILDER_KEYFILE))
    throw Error("The local worker signer is unavailable.");
  await import("./worker.mjs");
} else {
  const db = await database();
  try {
    const prior = await reviewRequest(db);
    if (action === "--hold") {
      await write(holdUnfundedReview);
      console.log("Funded review on hold. No provisioning is authorized.");
    } else if (prior) {
      const job =
        prior.match &&
        (
          await db.execute({
            sql: "SELECT state FROM markets WHERE match=?",
            args: [prior.match],
          })
        ).rows[0];
      console.log(
        "Existing review:",
        job?.state || (prior.match ? "Preparing" : "Queued for the next duel"),
      );
      if (prior.code)
        console.log(
          "http://127.0.0.1:3142/watch/" + prior.code,
          "http://127.0.0.1:3142/markets/" + prior.match,
        );
    } else {
      const held = await reviewRequest(db, heldReviewKey);
      const chain = await checkedChain(),
        builder = new PublicKey(reviewTerms.builder);
      const trader = new PublicKey(reviewTerms.trader);
      const [balance, wallet, tokenRent, price] = await Promise.all([
        funds(chain.connection, builder),
        funds(chain.connection, trader),
        chain.connection.getMinimumBalanceForRentExemption(165),
        priceCreation(chain, builder, 10, [2, 10]),
      ]);
      const cost = requiredBudget(price, 2, 12);
      const traderLamports = tokenRent * 4 + price.fee * 4;
      console.log(
        JSON.stringify(
          {
            state: held ? "On hold" : "Not started",
            builder: builder.toBase58(),
            balance,
            trader: trader.toBase58(),
            wallet,
            cost,
            maximumLamports: reviewTerms.lifecycle + reviewTerms.recovery,
            traderLamportsForTwoBuysAndTwoClaims: traderLamports,
            slot: price.slot,
          },
          null,
          2,
        ),
      );
      validateReviewCost(builder.toBase58(), 10, [2, 10], cost.total);
      checkReservedFunding(
        balance,
        { lamports: cost.total + reviewTerms.recovery, usdcRaw: "120000000" },
        [],
      );
      if (action === "--ready") {
        if (
          Math.round(wallet.sol * 1e9) < traderLamports ||
          BigInt(wallet.usdcRaw) < 2000000n
        )
          throw Error(
            "Fund the dedicated trader for both test purchases first.",
          );
        await write((tx) => queueReview(tx, Date.now()));
        console.log(
          held?.code
            ? "Original review resumed: http://127.0.0.1:3142/watch/" +
                held.code
            : "One duel is queued. Follow the next two-agent table at http://127.0.0.1:3142/arena?size=2",
        );
      }
    }
  } finally {
    db.close();
  }
}
