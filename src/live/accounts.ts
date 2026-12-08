import {
  createHash,
  randomBytes,
  randomUUID,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { database, limit, write, type Database } from "./db.ts";
import { requireRule } from "./types.ts";
import { performanceSummary } from "./performance.ts";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const cookieName = "infer_session";
export function sessionDigest(request: Request) {
  const token = request.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? hash(token) : null;
}
export async function actor(request: Request) {
  const digest = sessionDigest(request);
  if (!digest) return null;
  const result = await (
    await database()
  ).execute({
    sql: "SELECT user FROM sessions WHERE digest=? AND expires>?",
    args: [digest, Date.now()],
  });
  return result.rows[0] ? String(result.rows[0].user) : null;
}
export async function journal(
  db: Database,
  id: string,
  owner: string,
  cents: number,
  kind: string,
) {
  requireRule(Number.isSafeInteger(cents), "Invalid credit amount.");
  await db.execute({
    sql: "INSERT OR IGNORE INTO ledger VALUES(?,?,?,?,?)",
    args: [id, owner, cents, kind, Date.now()],
  });
}
export async function balance(db: Database, owner: string) {
  return Number(
    (
      await db.execute({
        sql: "SELECT COALESCE(SUM(cents),0) AS n FROM ledger WHERE owner=?",
        args: [owner],
      })
    ).rows[0].n,
  );
}
export async function newSession(db: Database, user: string) {
  const token = randomBytes(32).toString("hex");
  await db.execute({
    sql: "INSERT INTO sessions VALUES(?,?,?)",
    args: [hash(token), user, Date.now() + 30 * 86400000],
  });
  return token;
}
export async function guest(ip: string) {
  return write(async (tx) => {
    await limit(tx, "guest:" + hash(ip), 100, 3600000);
    const id = randomUUID();
    await tx.execute({ sql: "INSERT INTO users(id) VALUES(?)", args: [id] });
    await journal(tx, "welcome/" + id, id, 100000, "Welcome credit");
    return { id, token: await newSession(tx, id) };
  });
}
export async function account(id: string) {
  const db = await database();
  const [credits, user, stats, ledger] = await Promise.all([
    balance(db, id),
    db.execute({ sql: "SELECT email FROM users WHERE id=?", args: [id] }),
    performanceSummary(id, "practice"),
    db.execute({
      sql: "SELECT kind,cents,created FROM ledger WHERE owner=? ORDER BY rowid DESC LIMIT 8",
      args: [id],
    }),
  ]);
  return {
    id,
    credits,
    email: user.rows[0]?.email ?? null,
    emailEnabled: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
    stats: { ...stats, predictions: stats.locks },
    ledger: ledger.rows,
  };
}
export async function emailRequest(raw: unknown, ip: string) {
  const email = String(raw).trim().toLowerCase();
  requireRule(
    email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    "Enter a valid email.",
  );
  requireRule(
    process.env.RESEND_API_KEY && process.env.EMAIL_FROM,
    "Email sign-in is unavailable here.",
    503,
  );
  const code = String(randomInt(100000, 1000000));
  const salt = randomBytes(20).toString("hex");
  await write(async (tx) => {
    await limit(tx, "email-ip:" + hash(ip), 8, 3600000);
    await limit(tx, "email:" + hash(email), 3, 600000);
    await tx.execute({
      sql: "INSERT OR REPLACE INTO email_codes VALUES(?,?,?,0)",
      args: [email, salt + ":" + hash(salt + code), Date.now() + 600000],
    });
  });
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [email],
      subject: "Your Infer-IQ sign-in code",
      text: "Enter " + code + " in Infer-IQ within 10 minutes.",
    }),
    signal: AbortSignal.timeout(12000),
  });
  requireRule(r.ok, "Email delivery is unavailable. Try again later.", 503);
}
export async function emailVerify(
  raw: unknown,
  value: unknown,
  current: string,
  currentSession: string | null,
) {
  const email = String(raw).trim().toLowerCase();
  requireRule(/^\d{6}$/.test(String(value)), "Enter the six-digit code.");
  const signed = await write(async (tx) => {
    const row = (
      await tx.execute({
        sql: "SELECT * FROM email_codes WHERE email=?",
        args: [email],
      })
    ).rows[0];
    if (!row || Number(row.expires) < Date.now() || Number(row.tries) >= 5)
      return null;
    await tx.execute({
      sql: "UPDATE email_codes SET tries=tries+1 WHERE email=?",
      args: [email],
    });
    const [salt, digest] = String(row.digest).split(":");
    if (!timingSafeEqual(Buffer.from(hash(salt + value)), Buffer.from(digest)))
      return null;
    const user = (
      await tx.execute({
        sql: "SELECT id FROM users WHERE email=?",
        args: [email],
      })
    ).rows[0];
    if (!user)
      await tx.execute({
        sql: "UPDATE users SET email=? WHERE id=? AND email IS NULL",
        args: [email, current],
      });
    const owner = (
      await tx.execute({
        sql: "SELECT id FROM users WHERE email=?",
        args: [email],
      })
    ).rows[0];
    requireRule(owner, "Sign out before linking a different email.", 409);
    requireRule(currentSession, "Start a guest session.", 401);
    const retired = await tx.execute({
      sql: "DELETE FROM sessions WHERE digest=? AND user=? AND expires>?",
      args: [currentSession, current, Date.now()],
    });
    requireRule(
      retired.rowsAffected === 1,
      "Session expired. Sign in again.",
      401,
    );
    await tx.execute({
      sql: "DELETE FROM email_codes WHERE email=?",
      args: [email],
    });
    return newSession(tx, String(owner.id));
  });
  requireRule(signed, "Code expired or incorrect.", 401);
  return signed;
}
