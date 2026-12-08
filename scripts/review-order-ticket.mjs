import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright";
import {createClient} from "@libsql/client";
import { expect } from "@playwright/test";
import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import bs58 from "bs58";
import { agents } from "../src/live/profiles.ts";
import { catalog } from "../src/live/content.ts";
import { GENESIS, MINT, PROGRAM, rawUnits } from "../src/markets/model.ts";
import { swapInstructions } from "../src/markets/ticket.ts";
import { validateIntent } from "../src/markets/intent.ts";
import { checkWatchNavigation } from "./review-watch-navigation.mjs";

// The review site is read only here. All interactive fixtures live in a new local database.
// The browser's RPC, signer and receipt transport below have no external network access.
async function capture(locator, name) {
  const page = locator.page(),
    size = page.viewportSize(),
    box = await locator.boundingBox();
  await page.setViewportSize({
    ...size,
    height: Math.max(size.height, Math.ceil(box.height) + 200),
  });
  await locator.evaluate((el) =>
    window.scrollTo({
      top: window.scrollY + el.getBoundingClientRect().top - 105,
      behavior: "instant",
    }),
  );
  await locator.screenshot({ path: path.join(evidence, name) });
  await page.setViewportSize(size);
}
const root = process.cwd(),
  stage = path.resolve(
    process.env.INFER_TICKET_BUILD || ".infer-iq/live-review/site",
  );
const base = "http://127.0.0.1:3143",
  archives = path.join(root, "docs/review"),
  evidence = process.env.INFER_QA_OUTPUT ? path.resolve(process.env.INFER_QA_OUTPUT) : archives;
await mkdir(evidence, { recursive: true });
const saved = JSON.parse(
  await readFile(
    path.join(archives, "duel-6D3E194BE2-opening-quotes.json"),
    "utf8",
  ),
);
const source = await fetch(
  "http://127.0.0.1:3142/api/live/book/" + saved.match,
);
assert.equal(source.status, 200);
const book = await source.json();
assert.equal(book.job.phase, "CLAIMABLE");
const temp = await mkdtemp(path.join(root, ".infer-iq", "ticket-review-"));
const relativeDb = (dir) =>
  "file:" +
  path.relative(dir, path.join(temp, "fixtures.db")).split(path.sep).join("/");
process.env.INFER_DATABASE_URL = relativeDb(root);
const { database } = await import("../src/live/db.ts");
const db = await database(),
  wallet = Keypair.generate(),
  owner = wallet.publicKey.toBase58();
const stableKey = (s) =>
  new PublicKey(
    createHash("sha256")
      .update("infer-iq-local-ticket-qa/" + s)
      .digest(),
  );
const clock = Math.floor(Date.now() / 1000);
const fixtures = new Map();
for (const [size, phase] of [
  [2, "OPEN"],
  [3, "OPEN"],
  [4, "OPEN"],
  [5, "OPEN"],
  [2, "CLOSED"],
  ...(process.argv.includes("--watch") ? [[2,"INITIALIZING"],[2,"RESOLVING"],[2,"CLAIMABLE"]] : []),
]) {
  const id = "ticket-ui-" + size + "-" + phase,
    code = "QA" + size + phase;
  const lineup = [agents[3], agents[0], agents[1], agents[2], agents[4]].slice(
    0,
    size,
  );
  const seats = lineup.map((a) => ({
    ...book.archive.seats[0],
    id: "bot-" + a.id,
    agent: a.id,
    name: a.name,
  }));
  const duel = book.job.groups
    .find((g) => g.target)
    .legs.map((l) => ({ id: l.key, name: l.label }));
  const cards = [
    ...duel,
    ...catalog
      .filter((c) => c.pool === "players" && !duel.some((d) => d.id === c.id))
      .map(({ id, name }) => ({ id, name })),
  ].slice(0, size * 5);
  assert.equal(cards.length, size * 5);
  function group(target, outcomes) {
    const key = target ? "identity-" + target : "winner";
    return {
      id: key,
      target,
      numericId: 0,
      address: stableKey(id + key).toBase58(),
      outcomes: outcomes.map((o) => o.id),
      legs: outcomes.map((o, i) => ({
        key: o.id,
        label: o.name,
        numericId: i,
        address: stableKey(id + key + i).toBase58(),
      })),
    };
  }
  const groups = [group(null, seats), group(seats[0].id, cards)];
  if (size > 2) groups.push(group(seats[1].id, cards));
  const sigs = Object.fromEntries(
    groups.flatMap((g) =>
      [g.id, ...g.legs.map((l) => l.address)].map((k) => [k, "fixture-only"]),
    ),
  );
  sigs.commitment = "fixture-only";
  const end = ["OPEN","INITIALIZING"].includes(phase) ? clock + 245 : clock - 60;
  if(phase==="INITIALIZING") delete sigs[groups[1].legs[0].address];
  const shift = (end - book.job.end) * 1000,
    start = (end - 300) * 1000;
  const job = {
    ...book.job,
    match: id,
    code,
    phase,
    end,
    openedAt: clock - 1800,
    groups,
    sigs,
  };
  const round = Math.min(
    5,
    Math.max(1, 1 + Math.floor((clock * 1000 - start) / 60000)),
  );
  const history =
    size === 2
      ? book.archive.match.history
          .map((c) => ({ ...c, at: c.at + shift }))
          .filter((c) => c.at <= clock * 1000)
      : [];
  const publicView = {
    ...book.archive,
    code,
    size,
    seats,
    now: clock * 1000,
    status: "playing",
    match: {
      ...book.archive.match,
      id,
      cards,
      start,
      end: end * 1000,
      roundEnd: start + round * 60000,
      phase: "playing",
      round,
      history,
      result: null,
    },
  };
  await db.execute({
    sql: "INSERT INTO markets VALUES(?,?,?,?,?)",
    args: [id, code, phase, JSON.stringify(job), clock * 1000],
  });
  await db.execute({
    sql: "INSERT INTO reports VALUES(?,?,?,?,?)",
    args: [id, code, "arena", clock * 1000, JSON.stringify(publicView)],
  });
  // Only recorded pre-deadline observations are used for the visual replay.
  if (size === 2)
    for (const [i, g] of groups.entries())
      for (const [k, l] of g.legs.entries()) {
        const real = book.job.groups[i].legs[k];
        const points = book.observations.filter(
          (o) =>
            o.market === real.address &&
            o.at < book.job.end * 1000 &&
            o.at + shift <= clock * 1000,
        );
        for (const point of [points[0], points.at(-1)].filter(
          (v, i, a) => v && a.indexOf(v) === i,
        ))
          await db.execute({
            sql: "INSERT INTO observations VALUES(?,?,?,?,?)",
            args: [
              id,
              l.address,
              point.at + shift,
              point.price,
              point.liquidity,
            ],
          });
      }
  fixtures.set(id, { job, groups });
}
if(process.argv.includes("--watch")) {
  // A read-only copy of the real settled match supplies chart prices and public clue times.
  const j=book.job;
  await db.execute({sql:"INSERT INTO markets VALUES(?,?,?,?,?)",args:[j.match,j.code,j.phase,JSON.stringify(j),book.revision]});
  await db.execute({sql:"INSERT INTO reports VALUES(?,?,?,?,?)",args:[j.match,j.code,"engineering",j.end*1000,JSON.stringify(book.archive)]});
  await db.batch(book.observations.map(p=>({sql:"INSERT INTO observations VALUES(?,?,?,?,?)",args:[j.match,p.market,p.at,p.price,p.liquidity]})),"write");
  for(const t of book.trades) await db.execute({sql:"INSERT INTO trade_receipts(signature,market,owner,direction,units,output,fee,at,engineering,match) VALUES(?,?,?,?,?,?,?,?,?,?)",
    args:[t.signature,t.market,t.owner,t.direction,t.units,t.output,t.fee,t.at,t.engineering,j.match]});
  // Single-sample and empty legs stay distinguishable in isolated live fixtures.
  const one=fixtures.get("ticket-ui-3-OPEN"), sample=book.observations[0];
  await db.execute({sql:"INSERT INTO observations VALUES(?,?,?,?,?)",args:[one.job.match,one.groups[0].legs[0].address,clock*1000,sample.price,sample.liquidity]});
}
db.close();
const server = spawn(
  process.execPath,
  [
    path.join(root, "node_modules/next/dist/bin/next"),
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "3143",
  ],
  {
    cwd: stage,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      INFER_DATABASE_URL: relativeDb(stage),
      INFER_MARKETS: "0",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
);
let serverLog = "";
server.stdout.on("data", (b) => (serverLog += b));
server.stderr.on("data", (b) => (serverLog += b));
let browser;
const report = {
  at: new Date().toISOString(),
  source:
    "Isolated UI fixtures and intercepted wallet/RPC. No network signatures or broadcasts.",
  formats: [],
  layouts: [],
  checks: [],
};
try {
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) throw Error(serverLog);
    try {
      if ((await fetch(base + "/api/live/book/ticket-ui-2-OPEN")).ok) break;
    } catch {}
    await wait(250);
  }
  assert.equal(server.exitCode, null);
  browser = await chromium.launch({ channel: "chrome" });
  report.browser = browser.version();
  const { PmAmmClient } = createRequire(import.meta.url)("@pm-amm/sdk");
  const client = PmAmmClient.readOnly(
    new Connection("http://127.0.0.1:1"),
    new PublicKey(PROGRAM),
    new PublicKey(MINT),
  );
  const requests = [],
    approvals = [],
    sends = [];
  let ttl = 45000,
    interrupted = false,
    recorded = false,
    booked = 0,
    holdReceipt = false,
    fixturePriceFailure = false,
    staleDetails = null;
  let resolved = false,
    claimed = false,
    claimSignature = "";
  const known = new Set();
  const ticketCache = new Map();
  function position(match) {
    const address = fixtures.get(match).groups[0].legs[0].address;
    return {
      match,
      group: "winner",
      label: "VELIQ",
      address,
      yes: claimed ? "0" : String(8500000 + booked),
      no: "2000000",
      sellableYes: claimed ? "0" : String(8000000 + booked),
      sellableNo: "2000000",
      claimable: resolved && !claimed ? String(8000000 + booked) : "0",
      resolved,
    };
  }
  async function setup(width, theme) {
    const context = await browser.newContext({
      hasTouch:width<700,
      viewport: { width, height: 900 },
      colorScheme: theme,
      serviceWorkers: "block",
    });
    await context.routeWebSocket("**/*", (ws) => {
      ws.onMessage((raw) => {
        const m = JSON.parse(raw.toString());
        if (m.method === "signatureSubscribe") {
          ws.send(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: 1 }));
          setTimeout(
            () =>
              ws.send(
                JSON.stringify({
                  jsonrpc: "2.0",
                  method: "signatureNotification",
                  params: {
                    subscription: 1,
                    result: { context: { slot: 101 }, value: { err: null } },
                  },
                }),
              ),
            100,
          );
        } else if (m.id !== undefined)
          ws.send(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: true }));
      });
    });
    await context.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      const reply = (json, status = 200) =>
        route.fulfill({
          status,
          json,
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      if (url.hostname === "api.devnet.solana.com") {
        const m = req.postDataJSON();
        let result;
        if (m.method === "getGenesisHash") result = GENESIS;
        else if (m.method === "getMultipleAccounts") {
          const bytes = Buffer.alloc(82);
          bytes[44] = 6;
          const entry = {
            data: [bytes.toString("base64"), "base64"],
            lamports: 1,
            owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
            rentEpoch: 0,
            executable: false,
          };
          const sys = Buffer.alloc(40);
          sys.writeBigInt64LE(BigInt(Math.floor(Date.now() / 1000)), 32);
          result = {
            context: { slot: 101 },
            value: [
              { ...entry, executable: true },
              entry,
              { ...entry, data: [sys.toString("base64"), "base64"] },
            ],
          };
        } else if (m.method === "getAccountInfo") {
          const sys = Buffer.alloc(40);
          sys.writeBigInt64LE(BigInt(Math.floor(Date.now() / 1000)), 32);
          result = {
            context: { slot: 101 },
            value: {
              data: [sys.toString("base64"), "base64"],
              lamports: 1,
              owner: PROGRAM,
              rentEpoch: 0,
              executable: false,
            },
          };
        } else if (m.method === "getSignatureStatuses")
          result = {
            context: { slot: 101 },
            value: m.params[0].map((s) =>
              known.has(s)
                ? {
                    slot: 101,
                    confirmations: null,
                    err: null,
                    confirmationStatus: "finalized",
                  }
                : null,
            ),
          };
        else if (m.method === "getBlockHeight") result = 101;
        else if (m.method === "sendTransaction") {
          const tx = Transaction.from(Buffer.from(m.params[0], "base64"));
          const sig = bs58.encode(tx.signature);
          assert.equal(tx.feePayer.toBase58(), owner);
          sends.push(sig);
          known.add(sig);
          if (interrupted) {
            interrupted = false;
            return reply({
              jsonrpc: "2.0",
              id: m.id,
              error: {
                code: -32000,
                message: "Test transport interrupted after submission",
              },
            });
          }
          result = sig;
        } else throw Error("Unexpected local test RPC: " + m.method);
        return reply({ jsonrpc: "2.0", id: m.id, result });
      }
      if (url.origin !== base) return route.abort();
      if (url.pathname === "/api/live/session") return reply({ ok: true });
      if (url.pathname.startsWith("/api/live/rooms/"))
        return reply({ unchanged: true });
      if (url.pathname === "/api/live/portfolio")
        return reply({
          owner,
          sol: 0.02,
          usdcRaw: String(1000000000 - (booked ? 1000000 : 0)),
          positions: [position("ticket-ui-2-OPEN")],
          closed: [],
          history: [],
        });
      if (url.pathname === "/api/live/trade-receipt") {
        assert.ok(known.has(req.postDataJSON().signature));
        if (holdReceipt) await wait(250);
        if (req.postDataJSON().signature === claimSignature) claimed = true;
        recorded = true;
        booked = 1897763;
        return reply({ ok: true });
      }
      if (url.pathname === "/api/live/quote") {
        const q = req.postDataJSON();
        requests.push(q);
        assert.equal(q.wallet, owner);
        const f = fixtures.get(q.match);
        const g = f.groups.find((g) => g.legs.some((l) => l.address === q.leg));
        assert.ok(g && f.job.phase === "OPEN");
        if (q.type === "claim") {
          assert.ok(resolved && !claimed);
          const blockhash = stableKey(
            "claim-blockhash-" + requests.length,
          ).toBase58();
          const tx = new Transaction({
            feePayer: wallet.publicKey,
            recentBlockhash: blockhash,
          }).add(
            await client.ix.claimWinnings({
              signer: wallet.publicKey,
              market: new PublicKey(q.leg),
            }),
          );
          const data = {
            expected: 8000000 + booked,
            minimum: 0,
            blockhash,
            raw: tx
              .serialize({
                requireAllSignatures: false,
                verifySignatures: false,
              })
              .toString("base64"),
            networkFeeLamports: 5000,
            fee: 0,
            height: 2000,
            serverNow: Date.now(),
            expires: Date.now() + 45000,
          };
          validateIntent(tx, owner, q.leg, data, { kind: "claim" });
          ticketCache.set(tx.serializeMessage().toString("base64"), data);
          tx.partialSign(wallet);
          claimSignature = bs58.encode(tx.signature);
          return reply(data);
        }
        if (fixturePriceFailure) {
          fixturePriceFailure = false;
          return reply({ error: "Quote temporarily unavailable." }, 503);
        }
        const amount = rawUnits(q.amount);
        const sample = saved.groups[g.target ? 1 : 0];
        const expected = Math.floor(
          amount *
            (q.direction.startsWith("usdcTo")
              ? sample.expectedRaw / 1000000
              : 0.45),
        );
        const minimum = Math.floor(expected * (1 - q.slippage / 10000));
        const leg = new PublicKey(q.leg),
          block = stableKey(
            "unusable-local-blockhash-" + requests.length,
          ).toBase58();
        const steps = await swapInstructions(
          client,
          wallet.publicKey,
          leg,
          {
            yesMint: client.yesMint(leg),
            noMint: client.noMint(leg),
            authority: stableKey("authority"),
          },
          q.direction,
          amount,
          minimum,
        );
        const tx = new Transaction({
          feePayer: wallet.publicKey,
          recentBlockhash: block,
        }).add(...steps);
        const data = {
          expected,
          minimum,
          blockhash: block,
          raw: tx
            .serialize({ requireAllSignatures: false, verifySignatures: false })
            .toString("base64"),
          networkFeeLamports: 5000,
          fee: Math.floor(
            (q.direction.startsWith("usdcTo") ? amount : expected / 0.98) *
              0.02,
          ),
          height: 2000,
          simulatedAtSlot: 101,
          serverNow: Date.now(),
          expires: Date.now() + ttl,
        };
        validateIntent(tx, owner, q.leg, data, { kind: "swap", ...q });
        ticketCache.set(tx.serializeMessage().toString("base64"), data);
        if (staleDetails && q.amount === staleDetails.amount) {
          const gate = staleDetails;
          gate.seen();
          await gate.release;
        }
        return reply(data).catch(() => {});
      }
      if (req.method() !== "GET" && req.method() !== "HEAD")
        throw Error("Unexpected test write: " + url.pathname);
      return route.continue();
    });
    await context.exposeBinding("approveTicketFixture", async (_, raw) => {
      const tx = Transaction.from(Buffer.from(raw, "base64"));
      assert.ok(ticketCache.has(tx.serializeMessage().toString("base64")));
      assert.equal(tx.feePayer.toBase58(), owner);
      tx.partialSign(wallet);
      return [...tx.signature];
    });
    await context.addInitScript((address) => {
      localStorage.setItem(
        "infer-iq/wallet-choice",
        JSON.stringify({ mode: "phantom", address }),
      );
      const publicKey = { toBase58: () => address };
      window.phantom = {
        solana: {
          publicKey,
          connect: async () => ({ publicKey }),
          signTransaction: async (tx) => {
            window.fixtureApprovals = (window.fixtureApprovals || 0) + 1;
            await new Promise((resolve, reject) => {
              window.answerFixtureApproval = (ok) =>
                ok ? resolve() : reject(Error("User rejected the request."));
            });
            const sig = await window.approveTicketFixture(
              tx
                .serialize({
                  requireAllSignatures: false,
                  verifySignatures: false,
                })
                .toString("base64"),
            );
            tx.addSignature(tx.feePayer, window.Buffer.from(sig));
            return tx;
          },
        },
      };
    }, owner);
    const page = await context.newPage();
    page.on("pageerror", (e) => {approvals.push(page.url()+" · "+e.message);console.error(page.url(),e.message);});
    return { page, context };
  }
  if(process.argv.includes("--watch")) {
    async function appendObservation() {
      const local=createClient({url:relativeDb(root)}), sample=book.observations[0], fixture=fixtures.get("ticket-ui-3-OPEN");
      try {await local.execute({sql:"INSERT INTO observations VALUES(?,?,?,?,?)",args:[fixture.job.match,fixture.groups[0].legs[0].address,clock*1000+1000,sample.price,sample.liquidity]});}
      finally{local.close();}
    }
    const results=await checkWatchNavigation({setup,base,fixtures,archive:book,capture,appendObservation});
    assert.deepEqual(approvals,[]);
    assert.equal(sends.length,0);
    await writeFile(path.join(evidence,"watch-trade-browser.json"),JSON.stringify({...report,...results},null,2)+"\n");
    console.log(JSON.stringify(results));
  } else {
  const { page, context } = await setup(1440, "dark");
  const open = (p, size, phase = "OPEN") =>
    p.goto(base + "/markets/ticket-ui-" + size + "-" + phase);
  const ticket = page.getByRole("region", { name: "Order ticket" });
  const action = (mode, side) =>
    page.getByRole("button", { name: mode + " " + side, exact: true });
  async function review(text) {
    await action("Review " + text.split(" ")[0], text.split(" ")[1]).click();
    await expect(
      page.getByRole("button", { name: "Confirm " + text }),
    ).toBeEnabled();
  }
  for (const n of [2, 3, 4, 5]) {
    await open(page, n);
    const participants = page.getByLabel("Participating agent");
    assert.equal(await participants.locator("option").count(), n);
    await participants.selectOption({ index: n - 1 });
    assert.match(
      await ticket.locator("h2").innerText(),
      /^Will .* win the match\?$/,
    );
    await page.getByLabel("Market type").selectOption("identity");
    const who = page.getByLabel("Whose identity are you predicting?"),
      candidate = page.getByLabel("Candidate identity");
    assert.equal(await who.locator("option").count(), n);
    assert.equal(await candidate.locator("option").count(), n * 5);
    await candidate.selectOption({ index: 1 });
    assert.equal(
      await ticket.locator("h2").innerText(),
      "Does VELIQ hold " +
        (await candidate.locator("option:checked").innerText()) +
        "?",
    );
    const firstLeg = await candidate.inputValue();
    if (n > 2) {
      await who.selectOption({ index: 1 });
      await candidate.selectOption({ index: 1 });
      assert.notEqual(await candidate.inputValue(), firstLeg);
    }
    await who.selectOption({ index: n - 1 });
    await expect(candidate).toBeDisabled();
    await expect(ticket.getByText("Identity market unavailable")).toBeVisible();
    assert.equal(
      await ticket.getByRole("button", { name: /Review/ }).count(),
      0,
    );
    report.formats.push({ agents: n, candidates: n * 5 });
  }
  await open(page, 2);
  const amount = page.getByRole("textbox", { name: "Spend", exact: true }),
    status = ticket.locator(".ticket-status");
  await expect(page.getByText("Available 1,000 mock USDC")).toBeVisible();
  assert.equal(await ticket.getByText("Check transaction").count(), 0);
  const before = requests.length;
  await amount.fill("1001");
  await expect(ticket.getByText("Not enough mock USDC.")).toBeVisible();
  await amount.fill("1");
  await amount.fill("12");
  await amount.fill("1");
  await expect(status).toHaveText("Ready to review.");
  assert.equal(requests.length, before + 1);
  await review("buy YES");
  assert.equal(await page.evaluate(() => window.fixtureApprovals ?? 0), 0);
  await expect(
    ticket.getByText("1.897763 YES shares", { exact: true }),
  ).toBeVisible();
  await expect(
    ticket.getByText("1.878785 YES shares", { exact: true }),
  ).toBeVisible();
  await capture(ticket, "order-ticket-buy-dark.png");
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted:true})));
  await expect(ticket.getByRole("button", {name:"Confirm buy YES"})).toHaveCount(0);
  await review("buy YES");
  assert.equal(await page.evaluate(() => window.fixtureApprovals ?? 0), 0);
  await ticket.getByRole("button", { name: "Confirm buy YES" }).click();
  await expect(status).toHaveText("Awaiting wallet approval…");
  await page.evaluate(() => window.answerFixtureApproval(false));
  await expect(status).toContainText("Trade failed.");
  assert.equal(sends.length, 0);
  await page.locator('.ticket-side[data-side="NO"]').click();
  await review("buy NO");
  assert.equal(requests.at(-1).direction, "usdcToNo");
  await ticket.getByText("Advanced settings").click();
  await ticket.getByLabel("Maximum slippage").selectOption("50");
  await expect(
    ticket.getByRole("button", { name: "Confirm buy NO" }),
  ).toHaveCount(0);
  await review("buy NO");
  assert.equal(requests.at(-1).slippage, 50);
  await ticket.getByRole("tab", { name: "Buy" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(ticket.getByRole("tab", { name: "Sell" })).toBeFocused();
  await ticket.getByRole("radio", { name: "NO", exact: true }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(
    ticket.getByRole("radio", { name: "YES", exact: true }),
  ).toBeChecked();
  const shares = ticket.getByRole("textbox", { name: "Shares to sell" });
  await shares.fill("8.000001");
  await expect(ticket.getByText("Not enough YES shares.")).toBeVisible();
  await ticket.getByRole("button", { name: "25%" }).click();
  assert.equal(await shares.inputValue(), "2");
  await review("sell YES");
  assert.equal(requests.at(-1).direction, "yesToUsdc");
  await page.locator('.ticket-side[data-side="NO"]').click();
  await shares.fill("2.000001");
  await expect(ticket.getByText("Not enough NO shares.")).toBeVisible();
  await ticket.getByRole("button", { name: "Max", exact: true }).click();
  assert.equal(await shares.inputValue(), "2");
  ttl = 1700;
  await review("sell NO");
  assert.equal(requests.at(-1).direction, "noToUsdc");
  await expect(status).toHaveText("Quote expired.");
  await expect(
    ticket.getByRole("button", { name: "Confirm sell NO" }),
  ).toHaveCount(0);
  ttl = 45000;
  fixturePriceFailure = true;
  await ticket.getByRole("button", { name: "Refresh quote" }).click();
  await expect(status).toContainText("Quote temporarily unavailable");
  await ticket.getByRole("button", { name: "Refresh quote" }).click();
  await expect(status).toHaveText("Ready to review.");
  await open(page, 2);
  let releaseStale, notice;
  const seen = new Promise((resolve) => (notice = resolve));
  staleDetails = {
    amount: "3",
    seen: notice,
    release: new Promise((resolve) => (releaseStale = resolve)),
  };
  await amount.fill("3");
  await seen;
  await amount.fill("1");
  releaseStale();
  staleDetails = null;
  await review("buy YES");
  await expect(
    ticket.getByText("1.897763 YES shares", { exact: true }),
  ).toBeVisible();
  interrupted = true;
  await ticket.getByRole("button", { name: "Confirm buy YES" }).click();
  await expect(status).toContainText("Awaiting wallet approval");
  await page.evaluate(() => window.answerFixtureApproval(true));
  await expect(
    ticket.getByRole("button", { name: "Check transaction" }),
  ).toBeVisible();
  assert.equal(sends.length, 1);
  assert.equal(recorded, false);
  await page.reload();
  await ticket.getByRole("button", { name: "Check transaction" }).click();
  await expect(status).toHaveText("Transaction confirmed.");
  assert.equal(sends.length, 1);
  assert.equal(recorded, true);
  await expect(ticket.getByText("Check transaction")).toHaveCount(0);
  await page.getByRole("button", { name: "Positions", exact: true }).click();
  await expect(page.getByText(/VELIQ.*10\.397763 YES.*2 NO/)).toBeVisible();
  await page.getByRole("button", { name: "Market", exact: true }).click();
  await amount.fill("1");
  await review("buy YES");
  holdReceipt = true;
  await ticket.getByRole("button", { name: "Confirm buy YES" }).click();
  await expect(status).toContainText("Awaiting wallet approval");
  await page.evaluate(() => window.answerFixtureApproval(true));
  await expect(status).toContainText("Trade successful.");
  assert.ok(recorded);
  assert.equal(sends.length, 2);
  await open(page, 2, "CLOSED");
  await expect(
    ticket.getByText("Trading closed", { exact: true }),
  ).toBeVisible();
  await expect(ticket.getByRole("textbox")).toHaveCount(0);
  report.checks.push(
    "Debounce, stale response cancellation, four operations, spendable balances and sell fractions",
    "Minimum output and slippage, quote expiry and retry",
    "Keyboard tabs/radios, explicit review before wallet request, rejection and approval through a test provider",
    "Interrupted submission, reload and reconciliation without resending, successful confirmation and positions",
    "Open and closed fixtures",
  );
  await context.close();
  // Advance the same public match feed using its recorded clues. The client wall clock is deliberately wrong.
  const liveScene = await setup(1440, "dark"),
    sp = liveScene.page;
  await sp.clock.setFixedTime(new Date(Date.now() + 2 * 3600000));
  const scenePath = "/api/live/book/ticket-ui-2-OPEN";
  const scene = await (await sp.request.get(base + scenePath)).json();
  const start = Math.floor(Date.now() / 1000) * 1000 + 600000,
    end = start + 300000;
  scene.job.end = end / 1000;
  scene.job.openedAt = start / 1000 - 60;
  const savedHistory = book.archive.match.history.map((c) => ({
    ...c,
    at: start + c.at - book.archive.match.start,
  }));
  const snapshot = (at, round, phase = "LIVE", matchPhase = "playing") => {
    scene.revision++;
    scene.serverNow = at;
    scene.job.phase = phase;
    Object.assign(scene.archive.match, {
      start,
      end,
      round,
      roundEnd: start + round * 60000,
      phase: matchPhase,
      history: savedHistory.filter((c) => c.at <= at),
      result: matchPhase === "results" ? book.archive.match.result : null,
    });
  };
  snapshot(start - 90000, 1, "INITIALIZING", "opening");
  let response = scene;
  await sp.route("**" + scenePath, (route) =>
    route.fulfill({ json: response }),
  );
  const sync = async () => {
    const got = sp.waitForResponse((r) => r.url() === base + scenePath);
    await sp.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await got;
  };
  await open(sp, 2);
  const tl = sp.locator(".market-timeline"),
    clockBox = sp.locator(".trade-clock"),
    st = sp.locator(".order-ticket");
  await expect(clockBox.getByText("Awaiting market opening")).toBeVisible();
  snapshot(start - 50000, 1, "OPEN", "opening");
  await sync();
  await expect(clockBox.getByText("Market is live")).toBeVisible();
  await expect(clockBox.getByText("Battle starts in 0:50")).toBeVisible();
  await expect(tl.locator("h2")).toHaveText("Before the first clue");
  snapshot(start + 1000, 1);
  await sync();
  await expect(tl.locator("h2")).toHaveText("Round 1 of 5");
  await expect(tl.locator(".market-evidence li")).toHaveCount(0);
  snapshot(start + 20000, 1);
  await sync();
  await expect(tl.locator(".market-evidence li")).toHaveCount(2);
  assert.ok(
    (await tl.locator(".market-evidence").innerText()).includes(
      savedHistory[0].text,
    ),
  );
  snapshot(start + 61000, 2);
  await sync();
  await expect(tl.locator("li[data-done=true]")).toHaveCount(1);
  await expect(tl.locator(".timeline-announcement")).toContainText(
    "Round 1 complete",
  );
  await sp.getByLabel("Market type").selectOption("identity");
  await expect(tl.locator("li[data-done=true]")).toHaveCount(1);
  snapshot(start + 125000, 3);
  await sync();
  await expect(tl.locator("h2")).toHaveText("Round 3 of 5");
  snapshot(start + 204000, 4);
  await sync();
  await expect(tl.locator("li[data-done=true]")).toHaveCount(3);
  await tl.getByRole("button", { name: "Round 3 60%" }).click();
  await expect(tl.getByText(/Only public clues appear here/)).toBeVisible();
  assert.equal(await tl.locator(".market-evidence li").count(), 4);
  await tl.getByRole("button", { name: "Latest", exact: true }).click();
  await expect(tl.locator(".market-evidence li")).toHaveCount(2);
  const geometry = await tl
    .locator("li[data-done=true]")
    .evaluateAll((nodes) =>
      nodes.every(
        (node) =>
          node.querySelector("i").getBoundingClientRect().bottom <=
          node.querySelector(":scope > span").getBoundingClientRect().top,
      ),
    );
  assert.ok(geometry, "Milestone captions must sit below their marker.");
  await capture(tl, "market-progression-live-dark.png");
  const old = {
    ...scene,
    revision: scene.revision - 3,
    serverNow: start + 1000,
    archive: { ...scene.archive, match: { ...scene.archive.match, round: 1 } },
  };
  response = old;
  await sync();
  await expect(tl.locator("h2")).toHaveText("Round 4 of 5");
  response = scene;
  await liveScene.context.setOffline(true);
  await sp.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(st.getByRole("tab", { name: "Buy" })).toBeDisabled();
  await liveScene.context.setOffline(false);
  await sync();
  await expect(st.getByRole("tab", { name: "Buy" })).toBeEnabled();
  await sp.reload();
  await expect(tl.locator("li[data-done=true]")).toHaveCount(3);
  await expect(sp.getByLabel("Market type")).toHaveValue("identity");
  await sp.getByLabel("Market type").selectOption("winner");
  await sp.getByLabel("Participating agent").selectOption({ label: "VELIQ" });
  snapshot(end - 59000, 5);
  await sync();
  await expect(clockBox.getByText("Final minute to trade")).toBeVisible();
  snapshot(end - 8000, 5);
  await sync();
  await expect(clockBox.getByText("Final seconds to trade")).toBeVisible();
  await st.getByRole("textbox", { name: "Spend" }).fill("1");
  await st.getByRole("button", { name: "Review buy YES" }).click();
  await expect(
    st.getByRole("button", { name: "Confirm buy YES" }),
  ).toBeEnabled();
  snapshot(end - 1250, 5);
  await sync();
  // No more server update until the timer itself locks the page.
  await expect(clockBox.getByText("Trading locked")).toBeVisible({
    timeout: 3500,
  });
  await expect(st.getByRole("button", { name: "Confirm buy YES" })).toHaveCount(
    0,
  );
  await expect(st.getByRole("tab", { name: "Buy" })).toBeDisabled();
  snapshot(end + 4000, 5, "VERIFYING", "verifying");
  await sync();
  await expect(tl.locator(".settlement-progress strong")).toHaveText(
    "Verifying outcome",
  );
  assert.equal(await st.locator(".ticket-winner").count(), 0);
  snapshot(end + 6000, 5, "RESOLVING", "results");
  await sync();
  await expect(tl.getByText("Settling on Solana")).toBeVisible();
  await expect(st.locator(".ticket-winner b")).toHaveText("VELIQ");
  assert.equal(await st.getByRole("button", { name: /Claim/ }).count(), 0);
  scene.job.sigs["settle/" + scene.job.groups[0].legs[0].address] =
    "fixture-confirmation";
  snapshot(end + 20000, 5, "RESOLVING", "results");
  await sync();
  await expect(
    tl.getByText(/1 of 12 outcome confirmations recorded/),
  ).toBeVisible();
  resolved = true;
  snapshot(end + 40000, 5, "CLAIMABLE", "results");
  await sync();
  await expect(tl.getByText("Settlement confirmed")).toBeVisible();
  await expect(
    st.getByRole("link", { name: "Onchain settlement receipt" }),
  ).toBeVisible();
  await st.getByRole("button", { name: /Claim .* mock USDC/ }).click();
  await expect(st.locator(".ticket-status")).toContainText(
    "Awaiting wallet approval",
  );
  await sp.evaluate(() => window.answerFixtureApproval(true));
  await expect(st.locator(".ticket-status")).toHaveText("Claim confirmed.");
  await expect(
    st.getByRole("button", { name: /Claim .* mock USDC/ }),
  ).toHaveCount(0);
  assert.equal(claimed, true);
  await sp.getByLabel("Market type").selectOption("identity");
  await sp
    .getByLabel("Candidate identity")
    .selectOption({ label: "Paul Scholes" });
  await expect(st.locator(".ticket-winner b")).toHaveText("Paul Scholes");
  await expect(st.getByText("Settled to YES", { exact: true })).toBeVisible();
  report.checks.push(
    "Pre-market, pre-match, actual public reveals before round completion, R1–R5 milestones and evidence inspection",
    "Two-hour client clock skew, late arrival, reconnect, stale response rejection, last-minute and last-seconds warning",
    "Deadline locks an already reviewed order without another server response",
    "Delayed verification, result reveal, partial settlement, confirmation, isolated claim approval and reconciliation",
  );
  await liveScene.context.close();
  resolved = false;
  claimed = false;
  for (const [width, theme] of [
    [1440, "dark"],
    [1440, "light"],
    [390, "light"],
    [320, "dark"],
  ]) {
    const { page: p, context: c } = await setup(width, theme);
    await open(p, 2);
    await p.getByLabel("Market type").selectOption("identity");
    await p.getByLabel("Candidate identity").selectOption({ index: 0 });
    const t = p.getByRole("region", { name: "Order ticket" });
    await expect(t.getByText(/Available .*mock USDC/)).toBeVisible();
    await t.getByRole("button", { name: "1", exact: true }).click();
    await expect(t.locator(".ticket-status")).toHaveText("Ready to review.");
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.locator("html").getAttribute("data-theme"), theme);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    const chart = await p.locator(".market-chart").boundingBox(),
      card = await t.boundingBox();
    if (width < 700) assert.ok(card.y + card.height <= chart.y + 1);
    else assert.ok(chart.x + chart.width <= card.x);
    if (width === 1440 && theme === "light")
      await capture(
        p.locator(".market-workspace"),
        "order-ticket-market-light.png",
      );
    if (width === 390) await capture(t, "order-ticket-mobile-light.png");
    if (width === 320) await capture(t, "order-ticket-mobile-dark.png");
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const clockBounds = await p.locator(".trade-clock").boundingBox();
    assert.ok(
      clockBounds.y >= 0 && clockBounds.y + clockBounds.height < 900,
      "Trading countdown must be above the fold.",
    );
    report.layouts.push({
      width,
      theme,
      noOverflow: true,
      countdownAboveFold: true,
    });
    await c.close();
  }
  assert.deepEqual(approvals, [], "Browser runtime errors");
  await writeFile(
    path.join(evidence, "order-ticket-browser.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report, null, 2));
  }
} finally {
  await browser?.close();
  server.kill();
}
