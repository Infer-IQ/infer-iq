import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,unlink,rmdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
import {Connection,Keypair,PublicKey,SystemProgram,SYSVAR_CLOCK_PUBKEY} from "@solana/web3.js";
import {TOKEN_PROGRAM_ID} from "@solana/spl-token";
import {begin,digest,makeRoom,makeSeat} from "../engine.ts";
import {agents} from "../profiles.ts";
import {ARENA_SIZES} from "../formats.ts";
import {database} from "../db.ts";
import {readRoom,save} from "../service.ts";
import {mint,program} from "../../markets/chain.ts";
import {GENESIS,type MarketJob} from "../../markets/model.ts";
import {marketWork,putJob} from "../../markets/worker.ts";

test("the continuous worker opens each of four divisions only after both buys simulate and records exact chain-clock opening prices",async t=>{
  const local=await mkdtemp(path.join(tmpdir(),"infer-readiness-")), keyfile=path.join(local,"test.json"), builder=Keypair.generate();
  // Ephemeral local test key, never funded. All RPC methods are in-memory mocks.
  await writeFile(keyfile,JSON.stringify([...builder.secretKey]),{mode:0o600});
  t.after(async()=>{await unlink(keyfile);await rmdir(local);});
  Object.assign(process.env,{INFER_DATABASE_URL:"file::memory:?cache=shared",SOLANA_DEVNET_RPC:"http://127.0.0.1:1",INFER_LOCAL_REVIEW:"0",INFER_BUILDER_KEYFILE:keyfile});
  const db=await database(), owner=builder.publicKey, timestamp=1900000000,end=timestamp+3600;
  const clock=Buffer.alloc(40);clock.writeBigInt64LE(BigInt(timestamp),32);
  const mintData=Buffer.alloc(82);mintData[44]=6;
  const registry=new Map<string,{ group:PublicKey;legs:PublicKey[] }>();
  const owners=new Map<string,PublicKey>(), fixtureKey=()=>Keypair.generate().publicKey;
  let memo="",failAt=0,simulations=0,broadcasts=0;
  const amount=(n:number)=>({toNumber:()=>n});
  const state=(address:string)=>({authority:owner,collateralMint:mint,startTs:amount(timestamp),endTs:amount(end),lastAccrualTs:amount(timestamp),resolved:false,winningSide:0,
    group:owners.get(address),lZero:BigInt(400000)<<BigInt(48),reserveYes:BigInt(10000000)<<BigInt(48),reserveNo:BigInt(10000000)<<BigInt(48),totalLpShares:{isZero:()=>false},yesMint:fixtureKey(),noMint:fixtureKey()});
  const providers=Connection.prototype;
  t.mock.method(providers,"getGenesisHash",async()=>GENESIS);
  t.mock.method(providers,"getMultipleAccountsInfo",async(keys:PublicKey[])=>keys[0].equals(SYSVAR_CLOCK_PUBKEY)
    ? [{data:clock},...keys.slice(1).map(k=>({owner:program,data:Buffer.from(k.toBase58())}))]
    : [{executable:true},{owner:TOKEN_PROGRAM_ID,data:mintData},{data:clock}]);
  t.mock.method(providers,"getParsedTransaction",async()=>({meta:{err:null},transaction:{message:{accountKeys:[{signer:true,pubkey:owner}],instructions:[{programId:new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),parsed:memo}]}}}));
  t.mock.method(providers,"getLatestBlockhashAndContext",async()=>({context:{slot:1},value:{blockhash:fixtureKey().toBase58(),lastValidBlockHeight:100}}));
  t.mock.method(providers,"simulateTransaction",async()=>({context:{slot:1},value:{err:++simulations===failAt ? "failed":null}}));
  t.mock.method(providers,"sendRawTransaction",async()=>{broadcasts++;throw Error("Unexpected attempt to broadcast");});
  const client={fetchGroup:async(k:PublicKey)=>{const g=registry.get(k.toBase58())!;return {resolved:false,authority:owner,endTs:amount(end),legCount:g.legs.length,legs:g.legs};},
    ix:{swap:async()=>SystemProgram.transfer({fromPubkey:owner,toPubkey:owner,lamports:0})},
    program:{programId:program,account:{market:{fetchMultiple:async(ks:PublicKey[])=>ks.map(k=>state(k.toBase58()))}},coder:{accounts:{decode:(_name:string,data:Buffer)=>state(data.toString())}}}};
  t.mock.method(createRequire(import.meta.url)("@pm-amm/sdk").PmAmmClient,"readOnly",()=>client);
  for(const size of ARENA_SIZES) {
    const seats=agents.slice(0,size).map(a=>makeSeat("bot-"+a.id,a.name,a.id));
    const room=makeRoom("CHECK"+size,seats[0],size,"players");room.mode="arena";room.seats=seats;begin(room,timestamp*1000,true,1);
    const game=room.game!,groups=game.mapping.map((m,i)=>{
      const group=fixtureKey(),legs=m.outcomes.map(()=>fixtureKey());
      registry.set(group.toBase58(),{group,legs});
      for(const leg of legs) owners.set(leg.toBase58(),group);
      return {...m,address:group.toBase58(),numericId:i,legs:legs.map((l,k)=>({address:l.toBase58(),key:m.outcomes[k],label:m.outcomes[k],numericId:k}))};
    });
    const sigs:Record<string,string>={commitment:"fixture"};
    for(const g of groups) for(const key of [g.id,...g.legs.map(l=>l.address)]) sigs[key]="fixture";
    const j:MarketJob={match:game.id,code:room.code,builder:owner.toBase58(),commitment:game.commitment,seed:10,continuous:true,phase:"INITIALIZING",end,minimumWindow:1200,sigs,groups,lastObservation:0,error:null};
    memo=["Infer-IQ v1",j.match,j.commitment,digest(groups.map(g=>[g.id,g.address,g.legs.map(l=>[l.key,l.address])])),j.end].join(" ");
    await save(db,room,timestamp*1000);await putJob(db,j);
    simulations=0;failAt=2;
    await assert.rejects(marketWork(room.code),/could not execute/);
    assert.equal((await readRoom(db,room.code)).status,"preparing");
    simulations=0;failAt=0;
    await marketWork(room.code);
    const open=await readRoom(db,room.code);
    assert.equal(simulations,2);
    assert.equal(open.status,"playing");assert.equal(open.game!.start,(end-300)*1000);
    assert.deepEqual(open.game!.history,[]);
    const samples=await db.execute({sql:"SELECT * FROM observations WHERE match=?",args:[j.match]});
    assert.equal(samples.rows.length,size*6);
    assert.ok(samples.rows.every(p=>p.at===timestamp*1000 && Math.abs(Number(p.price)-.5)<1e-7));
  }
  assert.equal(broadcasts,0);
});
