import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { begin, digest, makeRoom, makeSeat } from "../engine.ts";
import { agents } from "../profiles.ts";
import { database } from "../db.ts";
import { readRoom, save } from "../service.ts";
import { GENESIS, type MarketJob } from "../../markets/model.ts";
import { marketWork, putJob } from "../../markets/worker.ts";
import { winningLeg } from "../../markets/settlement.ts";

test("the settlement worker holds disclosure, starts resolution immediately after proof, and reconciles a confirmed journal without resending", async (t) => {
  process.env.INFER_DATABASE_URL = "file::memory:?cache=shared";
  process.env.SOLANA_DEVNET_RPC = "http://127.0.0.1:1";
  process.env.INFER_LOCAL_REVIEW = "0";
  const dir = await mkdtemp(path.join(tmpdir(), "infer-ticket-worker-")),
    keyfile = path.join(dir, "fixture.json");
  const builder = Keypair.generate();
  await writeFile(keyfile, JSON.stringify([...builder.secretKey]), {
    mode: 0o600,
  });
  t.after(async () => {
    await unlink(keyfile);
    await rmdir(dir);
  });
  process.env.INFER_BUILDER_KEYFILE = keyfile;
  const roster = agents
    .slice(0, 2)
    .map((a) => makeSeat("bot-" + a.id, a.name, a.id));
  const room = makeRoom("LOCALWORKER", roster[0], 2, "players"),
    start = 1900000000000;
  room.seats = roster;
  room.mode = "arena";
  begin(room, start, true, 1);
  room.status = "playing";
  const game = room.game!;
  game.start = start;
  const addr = () => Keypair.generate().publicKey.toBase58();
  const groups = game.mapping.map((g) => ({
    ...g,
    address: addr(),
    numericId: 1,
    legs: g.outcomes.map((key, i) => ({
      address: addr(),
      key,
      label: key,
      numericId: i,
    })),
  }));
  const end = start / 1000 + 300,
    job: MarketJob = {
      match: game.id,
      code: room.code,
      commitment: game.commitment,
      builder: builder.publicKey.toBase58(),
      end,
      seed: 10,
      groups,
      sigs: { commitment: "local-memo" },
      phase: "CLOSED",
      error: null,
      lastObservation: 0,
    };
  const db = await database();
  await save(db, room, start);
  await putJob(db, job);
  const stamp = "test-signature-already-in-journal";
  await db.execute({
    sql: "INSERT INTO operations VALUES(?,?)",
    args: [
      "tx/" + game.id + "/settle/winner",
      JSON.stringify({ signature: stamp, height: 123 }),
    ],
  });
  let chainTime = end - 1,
    memoOkay = false,
    headerConfirmed = false,
    broadcasts = 0;
  const manifest = groups.map((g) => [
    g.id,
    g.address,
    g.legs.map((l) => [l.key, l.address]),
  ]);
  const memo = [
    "Infer-IQ v1",
    game.id,
    game.commitment,
    digest(manifest),
    end,
  ].join(" ");
  const session = Connection.prototype;
  t.mock.method(session, "getGenesisHash", async () => GENESIS);
  t.mock.method(session, "getMultipleAccountsInfo", async () => {
    const token = Buffer.alloc(82),
      clock = Buffer.alloc(40);
    token[44] = 6;
    clock.writeBigInt64LE(BigInt(chainTime), 32);
    return [
      { executable: true },
      { owner: TOKEN_PROGRAM_ID, data: token },
      { data: clock },
    ];
  });
  t.mock.method(session, "getParsedTransaction", async () => ({
    meta: { err: null },
    transaction: {
      message: {
        accountKeys: [{ signer: true, pubkey: builder.publicKey }],
        instructions: [
          {
            programId: new PublicKey(
              "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
            ),
            parsed: memoOkay ? memo : "wrong",
          },
        ],
      },
    },
  }));
  t.mock.method(session, "getSignatureStatuses", async () => ({
    value: [{ confirmationStatus: "finalized", err: null }],
  }));
  t.mock.method(session, "sendRawTransaction", async () => {
    broadcasts++;
    throw Error("The worker must reconcile the existing journal.");
  });
  const client = {
    fetchGroup: async (address: PublicKey) => {
      const group = groups.find((g) => g.address === address.toBase58())!;
      const result = (await readRoom(db, room.code)).game!.result!;
      return {
        resolved: headerConfirmed || group.target !== null,
        winningLeg: winningLeg(group, result),
      };
    },
    ix: { resolveGroup: async () => ({}) },
    program: {
      account: {
        market: {
          fetchMultiple: async (addresses: PublicKey[]) => {
            const group = groups.find(
              (g) => g.legs[0].address === addresses[0].toBase58(),
            )!;
            const result = (await readRoom(db, room.code)).game!.result!;
            const win = winningLeg(group, result);
            return addresses.map((_, i) => ({
              resolved: true,
              winningSide: i === win ? 1 : 2,
            }));
          },
        },
      },
    },
  };
  t.mock.method(
    createRequire(import.meta.url)("@pm-amm/sdk").PmAmmClient,
    "readOnly",
    () => client,
  );
  const stored = async () =>
    JSON.parse(
      String(
        (
          await db.execute({
            sql: "SELECT body FROM markets WHERE match=?",
            args: [game.id],
          })
        ).rows[0].body,
      ),
    ) as MarketJob;
  await assert.rejects(marketWork(room.code), /onchain trading deadline/);
  chainTime = end + 1;
  await assert.rejects(marketWork(room.code), /Commitment mismatch/);
  assert.equal((await stored()).phase, "VERIFYING");
  assert.equal((await readRoom(db, room.code)).game!.result, null);
  memoOkay = true;
  assert.equal(await marketWork(room.code), true);
  assert.equal((await stored()).sigs["settle/winner"], stamp);
  assert.equal((await stored()).phase, "RESOLVING");
  assert.ok((await readRoom(db, room.code)).game!.result);
  headerConfirmed = true;
  await marketWork(room.code);
  assert.equal((await stored()).phase, "CLAIMABLE");
  await marketWork(room.code);
  assert.equal(broadcasts, 0);
});
