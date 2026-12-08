// Validate the deployed program's treatment of other holders on existing, settled markets.
// Every message is unsigned and simulated. There is no send or wallet-loading path.
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {PublicKey,TransactionMessage,VersionedTransaction} from "@solana/web3.js";
import {getAssociatedTokenAddressSync} from "@solana/spl-token";
import {checkedChain,mint} from "../src/markets/chain.ts";
import {fetchMarkets} from "../src/markets/official-helpers.ts";
import {redemptionInstructions} from "../src/markets/recycling.ts";
const chain=await checkedChain(), {connection,client}=chain;
const read=async file=>JSON.parse(await readFile("docs/review/"+file,"utf8"));
const archives=await Promise.all(["devnet-winner.json","devnet-identity.json"].map(read));
const legs=archives.flatMap(j=>j.groups.flatMap(g=>g.legs.map(l=>({match:j.match,builder:j.builder,market:new PublicKey(l.address)}))));
const markets=await fetchMarkets(client,legs.map(l=>l.market));
const keys=legs.flatMap((l,i)=>{
  const m=markets[i];assert.ok(m?.resolved);
  const winning=m.winningSide===1 ? m.yesMint : m.noMint;
  return [winning,getAssociatedTokenAddressSync(winning,new PublicKey(l.builder))];
});
const infos=await connection.getMultipleAccountsInfo(keys,"finalized");
const token=(a,offset=64)=>a ? Number((Buffer.isBuffer(a.data)?a.data:Buffer.from(a.data[0],"base64")).readBigUInt64LE(offset)) : 0;
const candidates=legs.map((l,i)=>({...l,index:i,externalWinningRaw:token(infos[2*i],36)-token(infos[2*i+1])})).filter(x=>x.externalWinningRaw>0);
let proof=null;
for(const l of candidates) {
  const owner=new PublicKey(l.builder),m=markets[l.index];
  const ix=await redemptionInstructions(chain,owner,l.market);
  if(!ix) continue;
  const bh=await connection.getLatestBlockhash("finalized"), message=new TransactionMessage({payerKey:owner,recentBlockhash:bh.blockhash,instructions:ix}).compileToV0Message();
  const acc=[getAssociatedTokenAddressSync(mint,owner),m.vault,keys[l.index*2]];
  const before=await connection.getMultipleAccountsInfo(acc,"finalized");
  const sim=await connection.simulateTransaction(new VersionedTransaction(message),{sigVerify:false,commitment:"finalized",accounts:{encoding:"base64",addresses:acc.map(k=>k.toBase58())}});
  assert.equal(sim.value.err,null);
  const gain=token(sim.value.accounts[0])-token(before[0]), left=token(sim.value.accounts[1]), outstanding=token(sim.value.accounts[2],36);
  assert.ok(gain>0 && left>=outstanding && outstanding===l.externalWinningRaw);
  proof={match:l.match,market:l.market.toBase58(),slot:sim.context.slot,builderGainRaw:gain,remainingVaultRaw:left,externalWinningBeforeRaw:l.externalWinningRaw,externalWinningAfterRaw:outstanding};
  break;
}
const result={at:new Date().toISOString(),method:"Finalized account reads and unsigned devnet simulations. No broadcast.",examined:legs.length,withOutstandingExternalWins:candidates.length,proof};
await writeFile("docs/review/continuous-lp-claims.json",JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result));
