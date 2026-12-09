import { PublicKey } from "@solana/web3.js";
import { checkedChain, spendableFunds } from "../src/markets/chain.ts";
import { database, write } from "../src/live/db.ts";

const hour = 3600000;
const key = "treasury/predict-builder-faucet";
let nextCheck = 0;

// The shared lease reserves a whole cooldown before the single outbound POST.
// Never use a player wallet, a second IP, or an unconfirmed credit for admissions.
export async function topUpIfNeeded() {
  const now = Date.now();
  if (now < nextCheck || process.env.INFER_AUTO_BUILDER_FAUCET !== "1") return;
  nextCheck = now + 5 * 60000;
  const wallet = process.env.INFER_BUILDER_ADDRESS;
  if (wallet !== "Hk9Q71GVHUkcXiPMGbBueGxUF8ycfcfFYwecbpRH8kAx") return;
  const db = await database();
  const read = async (tx) => JSON.parse(String((await tx.execute({
    sql: "SELECT value FROM operations WHERE key=?", args: [key],
  })).rows[0]?.value ?? "{}"));
  const prior = await read(db);
  if (prior.until > now || prior.uncertain) return;
  const {connection} = await checkedChain();
  if (prior.signature) {
    const status = (await connection.getSignatureStatuses([prior.signature], {searchTransactionHistory:true})).value[0];
    if (status?.confirmationStatus !== "finalized") return;
  }
  const funds = await spendableFunds(connection, new PublicKey(wallet));
  if (BigInt(funds.usdcRaw) >= 301000000n) return;
  const save = (tx, state) => tx.execute({
    sql:"INSERT OR REPLACE INTO operations VALUES(?,?)", args:[key,JSON.stringify(state)],
  });
  const reserved = await write(async tx => {
    const latest = await read(tx);
    if (latest.until > now || latest.uncertain || latest.signature !== prior.signature) return false;
    await save(tx,{at:now, until:now+24*hour, uncertain:true});
    return true;
  });
  if (!reserved) return;
  const response = await fetch("https://pm-amm-devnet.vercel.app/api/faucet", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({wallet,role:"builder"}),
    redirect:"error", signal:AbortSignal.timeout(45000),
  });
  const data = await response.json().catch(()=>({}));
  const signature = typeof data.signature==="string" && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(data.signature) ? data.signature : undefined;
  const retry = response.headers.get("retry-after");
  const delay = retry && /^\d+$/.test(retry) ? Number(retry)*1000 : Math.max(0,(Date.parse(retry??"")||0)-now);
  await write(tx=>save(tx,{at:now,status:response.status,signature,
    until:now+Math.max(delay,signature?6*hour:24*hour),
    uncertain:!signature && ![402,429].includes(response.status)}));
}
