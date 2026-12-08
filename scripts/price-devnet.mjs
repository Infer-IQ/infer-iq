import { PublicKey } from "@solana/web3.js";
import { checkedChain, funds } from "../src/markets/chain.ts";
import { priceCreation, requiredBudget } from "../src/markets/budget.ts";
import { writeFileSync } from "node:fs";
const authority = new PublicKey(process.argv[2]);
if (process.argv.includes("--formats")) {
  const chain = await checkedChain();
  const sizes = [2, 3, 4, 5];
  const groups = sizes.flatMap((n) => [n, 5 * n]);
  const balance = await funds(chain.connection, authority);
  const price = await priceCreation(
    chain,
    authority,
    Number(process.env.INFER_SEED_USDC || 10),
    groups,
  );
  const configurations = sizes.map((n, i) => ({
    agents: n,
    outcomes: [n, 5 * n],
    ...requiredBudget(
      { ...price, groupDebits: price.groupDebits.slice(i * 2, i * 2 + 2) },
      2,
      6 * n,
    ),
  }));
  const evidence = {
    at: new Date().toISOString(),
    slot: price.slot,
    builder: authority.toBase58(),
    balance,
    method:
      "Unsigned devnet simulations; one winner and one featured identity group per format",
    configurations,
  };
  console.log(JSON.stringify(evidence, null, 2));
  if (process.argv[4])
    writeFileSync(process.argv[4], JSON.stringify(evidence, null, 2) + "\n", {
      flag: "wx",
    });
  process.exit(0);
}
const cost = await priceCreation(await checkedChain(), authority, 10);
const report = {
  at: new Date().toISOString(),
  cost,
  configurations: [
    [1, 3],
    [1, 15],
    [2, 18],
    [4, 48],
    [6, 130],
  ].map(([groups, legs]) => requiredBudget(cost, groups, legs)),
};
console.log(JSON.stringify(report, null, 2));
writeFileSync(
  "docs/review/devnet-budget.json",
  JSON.stringify(report, null, 2) + "\n",
);
