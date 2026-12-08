import { NextResponse } from "next/server";
import {
  account,
  actor,
  cookieName,
  emailRequest,
  emailVerify,
  guest,
  journal,
  sessionDigest,
} from "@/src/live/accounts";
import { database, limit, write } from "@/src/live/db";
import { command, snapshot } from "@/src/live/service";
import { agentStats, discover, marketSummary, publicReceipt } from "@/src/live/discover";
import { RuleError, requireRule, type Action } from "@/src/live/types";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ path: string[] }> };
const json = (value: unknown, status = 200) =>
  NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
const ip = (r: Request) =>
  process.env.VERCEL
    ? r.headers.get("x-vercel-forwarded-for") || "local"
    : "local";
function fail(e: unknown) {
  if (e instanceof RuleError) return json({ error: e.message }, e.status);
  const error = e instanceof Error ? e : null;
  const missing = error?.message.match(/Cannot find (?:module|package) ['"]([@\w./-]+)['"]/);
  console.error(
    JSON.stringify({
      event: "request_failed",
      kind: e instanceof Error ? e.name : "unknown",
      code: error && "code" in error && /^[A-Z_0-9]{1,64}$/.test(String(error.code)) ? error.code : undefined,
      missingModule: missing?.[1],
      location: error?.stack?.split("\n").find(line => /at .*\.(?:js|cjs|mjs):\d+:\d+/.test(line))?.match(/[\w./@-]+\.(?:js|mjs|cjs):\d+:\d+/)?.[0],
    }),
  );
  return json({ error: "Service unavailable. Please retry." }, 503);
}
function setCookie(r: Request, res: NextResponse, token: string) {
  res.cookies.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure:
      new URL(process.env.INFER_PUBLIC_ORIGIN || r.url).protocol === "https:" ||
      !!process.env.VERCEL,
    path: "/",
    maxAge: 2592000,
  });
  return res;
}
export async function GET(req: Request, ctx: Ctx) {
  try {
    const {
        path: [route, key],
      } = await ctx.params,
      url = new URL(req.url);
    if (route === "discover") return json(await discover());
    if (route === "agents" && key) return json(await agentStats(key));
    if (route === "receipts" && key) return json(await publicReceipt(key));
    if (route === "market-summary" && key) return json(await marketSummary(key));
    if (route === "price-history" && key)
      return json(await (await import("@/src/markets/trading")).priceHistory(key,url.searchParams.get("market")??"",Number(url.searchParams.get("after")??0)));
    if (route === "book" && key)
      return json(
        await (await import("@/src/markets/trading")).marketBook(key),
      );
    const id = await actor(req);
    if (route === "rooms" && key)
      return json(
        await snapshot(
          key,
          id,
          url.searchParams.get("watch") === "1",
          Number(url.searchParams.get("since") ?? -1),
        ),
      );
    requireRule(id, "Start a guest session.", 401);
    if (route === "account") return json(await account(id));
    if (route === "portfolio") {
      await write((tx) => limit(tx, "reads/" + id, 20, 60000));
      return json(
        await (
          await import("@/src/markets/trading")
        ).portfolio(url.searchParams.get("wallet")),
      );
    }
    return json({ error: "Not found." }, 404);
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request, ctx: Ctx) {
  try {
    const origin = req.headers.get("origin");
    const url = new URL(req.url);
    const expected =
      process.env.INFER_PUBLIC_ORIGIN ||
      url.protocol + "//" + (req.headers.get("host") || url.host);
    requireRule(!origin || origin === expected, "Origin unavailable.", 403);
    requireRule(
      req.headers.get("content-type")?.split(";")[0] === "application/json",
      "Send JSON.",
      415,
    );
    requireRule(
      Number(req.headers.get("content-length") || 0) <= 8192,
      "Request too large.",
      413,
    );
    const reader = req.body?.getReader();
    requireRule(reader, "Send a JSON command.");
    const decoder = new TextDecoder();
    let size = 0;
    let raw = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 8192) {
          void reader.cancel().catch(() => {});
          throw new RuleError("Request too large.", 413);
        }
        raw += decoder.decode(value, { stream: true });
      }
      raw += decoder.decode();
    } finally {
      reader.releaseLock();
    }
    let a: Action;
    try {
      a = JSON.parse(raw);
    } catch {
      throw new RuleError("Invalid JSON.");
    }
    requireRule(
      a && typeof a === "object" && !Array.isArray(a),
      "Invalid command.",
    );
    const {
        path: [route, key],
      } = await ctx.params,
      id = await actor(req);
    if (route === "session") {
      if (id) return json({ id });
      const created = await guest(ip(req));
      return setCookie(req, json({ id: created.id }), created.token);
    }
    requireRule(id, "Start a guest session.", 401);
    if (route === "rooms")
      return json(
        await command(
          id,
          req.headers.get("Idempotency-Key") || "",
          key || null,
          a,
        ),
      );
    if (route === "replenish") {
      const requestId = req.headers.get("Idempotency-Key");
      requireRule(
        requestId && /^[\w-]{12,80}$/.test(requestId),
        "Action identifier required.",
      );
      await write(async (tx) => {
        await limit(tx, "refill/" + id, 6, 60000);
        await journal(
          tx,
          "refill/" + id + "/" + requestId,
          id,
          100000,
          "Free refill",
        );
      });
      return json(await account(id));
    }
    if (route === "email" && a.type === "request") {
      await emailRequest(a.email, ip(req));
      return json({ sent: true });
    }
    if (route === "email" && a.type === "verify")
      return setCookie(
        req,
        json({ connected: true }),
        await emailVerify(a.email, a.code, id, sessionDigest(req)),
      );
    if (route === "logout") {
      const digest = sessionDigest(req);
      if (digest)
        await (
          await database()
        ).execute({
          sql: "DELETE FROM sessions WHERE digest=?",
          args: [digest],
        });
      const res = json({ signedOut: true });
      res.cookies.delete(cookieName);
      return res;
    }
    if (route === "quote" || route === "trade-receipt") {
      await write((tx) => limit(tx, "trading/" + id, 30, 60000));
      const trading = await import("@/src/markets/trading");
      return json(
        route === "quote"
          ? await trading.quote(id, a)
          : await trading.receipt(a),
      );
    }
    return json({ error: "Not found." }, 404);
  } catch (e) {
    return fail(e);
  }
}
