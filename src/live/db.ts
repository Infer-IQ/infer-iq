import { createClient, type Client, type Transaction } from "@libsql/client";
import { mkdirSync } from "node:fs";
import { requireRule } from "./types.ts";
export type Database = Client | Transaction;
let opening: Promise<Client> | undefined;
let writeQueue: Promise<unknown> = Promise.resolve();
export function database(): Promise<Client> {
  if (!opening)
    opening = open().catch((e) => {
      opening = undefined;
      throw e;
    });
  return opening;
}
async function open() {
  const explicitUrl = process.env.INFER_DATABASE_URL;
  const url =
    explicitUrl || process.env.TURSO_DATABASE_URL || "file:.infer-iq/rooms.db";
  const authToken = explicitUrl
    ? process.env.INFER_DATABASE_TOKEN
    : process.env.TURSO_AUTH_TOKEN;
  requireRule(
    !process.env.VERCEL || /^(libsql|https):\/\//.test(url),
    "Hosted rooms need a durable remote database.",
    503,
  );
  if (url.startsWith("file:.infer-iq/"))
    mkdirSync(".infer-iq", { recursive: true, mode: 0o700 });
  const db = createClient({ url, authToken });
  if (url.startsWith("file:")) await db.execute("PRAGMA journal_mode=WAL");
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY, user TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS email_codes(email TEXT PRIMARY KEY, digest TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, mode TEXT NOT NULL, status TEXT NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS room_schedule ON rooms(status, mode, updated);
    CREATE TABLE IF NOT EXISTS commands(actor TEXT, key TEXT, hash TEXT NOT NULL, room TEXT NOT NULL, PRIMARY KEY(actor,key));
    CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY, owner TEXT NOT NULL, cents INTEGER NOT NULL, kind TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ledger_by_owner ON ledger(owner);
    CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY, period INTEGER NOT NULL, count INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, room TEXT NOT NULL, mode TEXT NOT NULL, ended INTEGER NOT NULL, public TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS performances(match TEXT, actor TEXT, name TEXT, mode TEXT, pool TEXT, score INTEGER, place INTEGER, correct INTEGER, predictions INTEGER, win INTEGER, eligible INTEGER, early_correct INTEGER, early_count INTEGER, confidence TEXT, PRIMARY KEY(match,actor));
    CREATE INDEX IF NOT EXISTS performance_actor ON performances(mode,actor);
    CREATE TABLE IF NOT EXISTS ratings(actor TEXT PRIMARY KEY, mu REAL NOT NULL, sigma REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS operations(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS markets(match TEXT PRIMARY KEY, code TEXT NOT NULL, state TEXT NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS observations(match TEXT, market TEXT, at INTEGER, price REAL, liquidity REAL, PRIMARY KEY(match,market,at));
    CREATE TABLE IF NOT EXISTS trade_receipts(signature TEXT PRIMARY KEY, match TEXT NOT NULL, market TEXT NOT NULL, owner TEXT NOT NULL, direction TEXT, units TEXT, output TEXT, fee TEXT, at INTEGER NOT NULL, engineering INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS receipt_history ON trade_receipts(match,market,at);
  `);
  return db;
}
export function write<T>(run: (tx: Transaction) => Promise<T>): Promise<T> {
  const work = writeQueue.then(async () => {
    const db = await database();
    for (let attempt = 0; ; attempt++) {
      let tx: Transaction | undefined;
      try {
        tx = await db.transaction("write");
        const value = await run(tx);
        await tx.commit();
        return value;
      } catch (e) {
        if (tx && !tx.closed) await tx.rollback();
        if (!String(e).includes("SQLITE_BUSY") || attempt >= 5) throw e;
      } finally {
        tx?.close();
      }
      await new Promise((r) => setTimeout(r, 25 * 2 ** attempt));
    }
  });
  writeQueue = work.catch(() => {});
  return work;
}
export async function limit(
  db: Database,
  key: string,
  count: number,
  windowMs: number,
) {
  const period = Math.floor(Date.now() / windowMs);
  const row = await db.execute({
    sql: "INSERT INTO limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN period=excluded.period THEN count+1 ELSE 1 END,period=excluded.period RETURNING count",
    args: [key, period],
  });
  requireRule(
    Number(row.rows[0].count) <= count,
    "Please wait before trying again.",
    429,
  );
}
