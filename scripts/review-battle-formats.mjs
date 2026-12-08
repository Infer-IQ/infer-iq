import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import sharp from "sharp";
import { agents } from "../src/live/profiles.ts";

const base = process.env.PREVIEW_URL || "http://127.0.0.1:3136";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
});
const evidence = {
  checkedAt: new Date().toISOString(),
  browser: browser.version(),
  viewports: [],
  journeys: [],
  errors: [],
};

async function ready(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.locator(".agent-dossier img").evaluateAll((images) =>
    Promise.all(
      images.map(async (image) => {
        image.loading = "eager";
        await image.decode();
      }),
    ),
  );
}
async function bounds(page) {
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "Page overflows at " + page.url(),
  );
  const cards = await page.locator(".agent-dossier").evaluateAll((els) =>
    els.map((e) => {
      const media = e.querySelector(".dossier-media").getBoundingClientRect();
      const copy = e.querySelector(".dossier-copy").getBoundingClientRect();
      const name = e.querySelector("h2,h3").getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(e.querySelector("h2,h3"));
      const word = text.getBoundingClientRect();
      const separate =
        Math.min(media.right, copy.right) - Math.max(media.left, copy.left) <
          1 ||
        Math.min(media.bottom, copy.bottom) - Math.max(media.top, copy.top) < 1;
      return {
        agent: e.querySelector("h2,h3").textContent,
        separate,
        fits:
          word.right <= copy.right + 1 &&
          word.left >= copy.left - 1 &&
          name.bottom <= copy.bottom + 1,
      };
    }),
  );
  for (const c of cards)
    assert.ok(c.separate && c.fits, JSON.stringify({ url: page.url(), ...c }));
  return cards.length;
}

async function approvalSheet() {
  const bands = [];
  for (const theme of ["dark", "light"]) {
    const context = await browser.newContext({
      viewport: { width: 1560, height: 950 },
      deviceScaleFactor: 1.5,
      colorScheme: theme,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto(base + "/arena?art=proposal");
    await ready(page);
    await page.evaluate(
      ({ theme, mottos }) => {
        const gallery = document.querySelector(".agent-strip").cloneNode(true);
        const root = document.createElement("section");
        root.className = "studio approval-sheet";
        Object.assign(root.style, {
          position: "absolute",
          inset: "0 0 auto",
          zIndex: 5000,
          background: "var(--page-bg)",
          minHeight: "0",
          maxWidth: "none",
          padding: "32px 56px 38px",
        });
        const header = document.createElement("header");
        header.style.cssText =
          "display:flex;align-items:baseline;justify-content:space-between;gap:20px;border-bottom:1px solid var(--line-strong);padding-bottom:11px;margin-bottom:18px";
        const name = document.createElement("h1");
        name.textContent = "THE INFER 5";
        name.style.fontSize = "46px";
        const label = document.createElement("span");
        label.textContent =
          "Infer-IQ   /   " +
          (theme === "dark" ? "Dark" : "Light") +
          " presentation";
        label.style.cssText =
          "font:650 14px var(--font-sans);color:var(--text-secondary)";
        header.append(name, label);
        root.append(header, gallery);
        gallery.style.cssText = "margin:0;gap:16px";
        gallery.querySelectorAll(".agent-dossier").forEach((card, i) => {
          const quote = document.createElement("p");
          quote.className = "dossier-motto";
          quote.textContent = mottos[i];
          quote.style.cssText =
            "margin:9px 0 0;font:italic 500 18px/1.35 var(--font-editorial)";
          card.querySelector(".dossier-copy").append(quote);
          card.querySelector(".dossier-media").style.aspectRatio = "1.15";
          card.querySelector("img").sizes = "320px";
        });
        document.body.append(root);
      },
      { theme, mottos: agents.map((a) => a.motto) },
    );
    await ready(page);
    bands.push(await page.locator(".approval-sheet").screenshot());
    await context.close();
  }
  const dims = await Promise.all(bands.map((b) => sharp(b).metadata()));
  await sharp({
    create: {
      width: dims[0].width,
      height: dims[0].height + dims[1].height,
      channels: 3,
      background: "#161719",
    },
  })
    .composite(
      bands.map((input, i) => ({
        input,
        left: 0,
        top: i ? dims[0].height : 0,
      })),
    )
    .webp({ quality: 93 })
    .toFile("docs/review/infer-5-comparison.webp");
}

async function practice(page, pool) {
  await page.goto(base + "/play");
  await page.getByRole("button", { name: "Football " + pool }).click();
  await page.getByRole("button", { name: "2 seats" }).click();
  await page.getByRole("button", { name: "Create practice room" }).click();
  await page.getByRole("button", { name: "Start match" }).click();
  const chooser = page.locator(".candidate-pool");
  await chooser.locator("summary").click();
  const code = new URL(page.url()).pathname.split("/").pop();
  const snapshot = await (
    await page.request.get(base + "/api/live/rooms/" + code)
  ).json();
  assert.ok(
    snapshot.match.cards.every(
      (c) => Object.keys(c).sort().join() === "id,name",
    ),
  );
  assert.equal(snapshot.match.cards.length, 10);
  const labels = await chooser.locator("li button").allTextContents();
  assert.deepEqual(
    labels,
    snapshot.match.cards.map((c) => c.name),
  );
  assert.equal(await chooser.locator("a").count(), 0);
  const first = chooser.locator("li button:enabled").first();
  const name = await first.innerText();
  await first.click();
  assert.equal(
    await page
      .getByLabel("Predicted identity")
      .locator("option:checked")
      .textContent(),
    name,
  );
  await page.getByRole("button", { name: "Lock prediction" }).click();
  await page.getByRole("button", { name: "Confirm lock" }).click();
  await page.getByText(/Prediction locked · Round/).waitFor();
  const saved = await (
    await page.request.get(base + "/api/live/rooms/" + code)
  ).json();
  assert.ok(saved.match.own.predictions.some((p) => p.locked));
  evidence.journeys.push({
    pool,
    candidates: 10,
    action: "Shortlist selection and confirmed lock",
    publicFields: ["id", "name"],
  });
}

try {
  if (process.argv.includes("--sheet")) await approvalSheet();
  if (!process.argv.includes("--sheet-only")) {
    const info = await (await fetch(base + "/api/live/discover")).json();
    assert.ok(
      info.history.length && info.markets.length,
      "Use a review database with verified archives.",
    );
    for (const width of [320, 390, 768, 1024, 1440])
      for (const theme of ["dark", "light"]) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          colorScheme: theme,
          hasTouch: width < 768,
          isMobile: width < 768,
          reducedMotion: "reduce",
        });
        const page = await context.newPage();
        page.on("pageerror", (e) => evidence.errors.push(e.message));
        await page.goto(base);
        await page.locator(".certainty-path").scrollIntoViewIfNeeded();
        const stages = await page
          .locator(".certainty-path li")
          .allTextContents();
        assert.deepEqual(stages, [
          "Round 120%",
          "Round 240%",
          "Round 360%",
          "Round 480%",
          "DecisionLocked",
        ]);
        const progression = await page
          .locator(".certainty-path li")
          .evaluateAll((nodes) =>
            nodes.map((n) => {
              const range = document.createRange();
              range.selectNodeContents(n.querySelector("strong"));
              const box = range.getBoundingClientRect(),
                dot = n.querySelector("i").getBoundingClientRect();
              const path = n.parentElement.getBoundingClientRect();
              return {
                left: box.left,
                right: box.right,
                top: dot.top,
                inside:
                  box.right <= path.right + 1 &&
                  box.left >= path.left - 1 &&
                  dot.bottom <= path.bottom + 1 &&
                  dot.top >= box.bottom - 1,
              };
            }),
          );
        assert.ok(
          progression.every(
            (p, i) =>
              p.inside &&
              (i === 0 ||
                (p.left >= progression[i - 1].right - 0.5 &&
                  p.top < progression[i - 1].top)),
          ),
          JSON.stringify({ width, progression }),
        );
        for (const a of agents) {
          await page.getByRole("button", { name: a.name, exact: true }).click();
          await ready(page);
          assert.equal(
            await page.locator(".dossier-featured h3").innerText(),
            a.name,
          );
          await bounds(page);
        }
        await page.goto(base + "/arena");
        await ready(page);
        assert.equal(await bounds(page), 5);
        assert.equal(
          await page.locator("html").getAttribute("data-theme"),
          theme,
        );
        if (width === 320 || width === 1440) {
          for (const n of [2, 3, 4, 5]) {
            await page
              .getByRole("link", { name: n + " agents", exact: true })
              .click();
            await page.waitForURL("**/arena?size=" + n);
            await page
              .getByRole("link", { name: n + " agents", exact: true })
              .and(page.locator('[aria-current="page"]'))
              .waitFor();
            assert.ok(
              (
                await page
                  .locator(".battle-card .battle-top > :first-child")
                  .allTextContents()
              ).every((text) => text === n + "-agent battle"),
            );
            assert.ok(
              (
                await page
                  .getByRole("heading", { name: "Upcoming battles" })
                  .locator("..")
                  .locator("strong")
                  .allTextContents()
              ).includes(n + "-agent battle"),
            );
          }
          await page.goto(base + "/arena/IQ-01?size=2");
          await page
            .getByRole("heading", { name: "Exhibition form" })
            .waitFor();
          await bounds(page);
          await page.goto(base + "/markets?size=3");
          const identity = page
            .locator(".market-listing .event-row")
            .filter({ hasText: /Identity/ })
            .first();
          await identity.click();
          await page.getByRole("heading", { name: /Who is/ }).waitFor();
          assert.ok(
            (
              await page
                .getByRole("combobox", { name: "Market", exact: true })
                .inputValue()
            ).startsWith("identity-"),
          );
          await bounds(page);
          if (
            (width === 320 && theme === "light") ||
            (width === 1440 && theme === "dark")
          )
            await practice(page, width === 320 ? "clubs" : "players");
        }
        evidence.viewports.push({
          width,
          theme,
          dossiers: 5,
          stages: 5,
          overlaps: 0,
          horizontalOverflow: false,
        });
        await context.close();
      }
    let live = info.rooms.find(
      (r) => r.mode === "arena" && r.status === "playing",
    );
    for (let i = 0; !live && i < 32; i++) {
      await new Promise((ok) => setTimeout(ok, 2000));
      live = (
        await (await fetch(base + "/api/live/discover")).json()
      ).rooms.find((r) => r.mode === "arena" && r.status === "playing");
    }
    assert.ok(live, "Waiting for an exhibition");
    const page = await browser.newPage();
    await page.goto(base + "/watch/" + live.code);
    await page.getByRole("heading", { name: "Read the field." }).waitFor();
    await page.locator(".candidate-pool summary").click();
    const watch = await (
      await page.request.get(base + "/api/live/rooms/" + live.code + "?watch=1")
    ).json();
    assert.ok(!watch.match.own && !watch.match.result);
    assert.ok(
      watch.match.cards.every(
        (c) => Object.keys(c).sort().join() === "id,name",
      ),
    );
    assert.equal(
      await page.locator(".candidate-pool li").count(),
      live.seats.length * 5,
    );
    evidence.journeys.push({
      action: "Live spectator view",
      format: live.seats.length,
      publicFields: ["id", "name"],
    });
    await page.goto(base + "/arena?art=current");
    await ready(page);
    assert.equal(
      await page.locator('.agent-strip [data-collection="current"]').count(),
      5,
    );
    assert.equal(await bounds(page), 5);
    assert.deepEqual(evidence.errors, []);
    await writeFile(
      "docs/review/arena-ui-verification.json",
      JSON.stringify(evidence, null, 2) + "\n",
    );
    console.log(
      JSON.stringify({
        layouts: evidence.viewports.length,
        journeys: evidence.journeys,
        errors: evidence.errors,
      }),
    );
  }
} finally {
  await browser.close();
}
