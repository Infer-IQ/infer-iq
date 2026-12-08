import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import sharp from "sharp";
const base = process.env.PREVIEW_URL || "http://127.0.0.1:3120";
const dir = "docs/review";
await mkdir(dir, { recursive: true });
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
});
const cap = async (page, name) =>
  sharp(await page.screenshot())
    .webp({ quality: 82 })
    .toFile(dir + "/" + name + ".webp");
const errors = [],
  metrics = [],
  checks = [];
const screen = (p) => {
  p.on("pageerror", (err) => errors.push(err.message));
};
const check = (label, condition = true) => {
  assert.ok(condition, label);
  checks.push(label);
  console.log(label);
};
try {
  const host = await browser.newContext({
      viewport: { width: 1024, height: 900 },
      colorScheme: "light",
    }),
    friend = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      colorScheme: "dark",
    });
  const a = await host.newPage(),
    b = await friend.newPage();
  screen(a);
  screen(b);
  await a.goto(base + "/play");
  await a.getByRole("button", { name: "2 seats" }).click();
  await a.getByRole("button", { name: "With friends" }).click();
  await a.getByLabel("Your display name").fill("Morgan");
  await a.getByRole("button", { name: "Create practice room" }).click();
  await a.waitForURL("**/play/room/**");
  const url = a.url();
  await b.goto(url);
  await b.getByLabel("Your name").fill("River");
  await b.getByRole("button", { name: "Join room" }).click();
  await b.getByRole("button", { name: "Ready up" }).click();
  await a.getByText("River", { exact: true }).waitFor();
  await cap(a, "practice-lobby");
  console.log("Shared room", url);
  await a.getByRole("button", { name: "Start match" }).click();
  for (const p of [a, b])
    await p.getByRole("heading", { name: "First system reveal" }).waitFor();
  await Promise.all(
    [a, b].map(async (p) => {
      await p.locator(".clue-options button").first().click();
      await p.getByRole("button", { name: "Confirm clue" }).click();
    }),
  );
  for (const p of [a, b])
    await p.getByRole("heading", { name: "Clues revealed" }).waitFor();
  check(
    "Two independent browser sessions shared the lobby and simultaneous public reveal.",
  );
  const their = await b
      .locator(".playing-card:not(.concealed) strong")
      .innerText(),
    ours = await a.locator(".playing-card:not(.concealed) strong").innerText();
  check("Players received distinct private cards.", their !== ours);
  await a.getByLabel("Predicted identity").selectOption({ label: their });
  await a.getByRole("button", { name: "75%", exact: true }).click();
  await a.getByRole("button", { name: "Save read" }).click();
  await a.getByRole("button", { name: "Saved", exact: true }).waitFor();
  await b.getByLabel("Predicted identity").selectOption({ label: ours });
  await b.getByRole("button", { name: "50%", exact: true }).click();
  await b.getByRole("button", { name: "Lock prediction" }).click();
  await b.getByRole("button", { name: "Confirm lock" }).click();
  await b.getByText(/Prediction locked/).waitFor();
  await a.reload();
  await a.getByRole("button", { name: "Saved", exact: true }).waitFor();
  check(
    "A reload restored the saved private prediction and the other seat retained its lock.",
  );
  await cap(a, "active-players");
  await cap(b, "locked-mobile");
  await a.locator("summary", { hasText: "Opponent cards" }).click();
  await cap(a, "hidden-backs");
  const code = url.split("/").pop();
  const raw = await b.evaluate(async (c) => {
    const r = await fetch("/api/live/rooms/" + c);
    return await r.json();
  }, code);
  check(
    "Viewer payload excludes salts, assignments and opposing drafts.",
    !raw.match.result &&
      !raw.match.assignments &&
      !raw.match.salt &&
      raw.match.own.revisions.every((p) => p.target !== raw.viewer),
  );
  const review = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      colorScheme: "light",
      reducedMotion: "reduce",
    }),
    p = await review.newPage();
  screen(p);
  await p.goto(base, { waitUntil: "networkidle" });
  await cap(p, "desktop-light");
  await p.evaluate(() => {
    window.originalFan = [...document.querySelectorAll("button.hero-card")];
  });
  for (const width of [320, 360, 375, 390, 412, 430, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    await p.locator("button.hero-card").nth(1).click();
    await p.locator(".theme-toggle").click();
    const stable = await p.evaluate(
      () =>
        window.originalFan.every(
          (card, i) =>
            card === document.querySelectorAll("button.hero-card")[i],
        ) && document.documentElement.scrollWidth <= innerWidth,
    );
    check("Hero identity and width at " + width + "px", stable);
  }
  await p.emulateMedia({ colorScheme: "dark" });
  await p.goto(base + "/arena", { waitUntil: "networkidle" });
  await cap(p, "infer-five");
  await p.goto(base + "/portfolio", { waitUntil: "networkidle" });
  await cap(p, "wallet-portfolio");
  const proof = JSON.parse(await readFile(dir + "/devnet-winner.json", "utf8"));
  await p.goto(base + "/markets/" + proof.match, { waitUntil: "networkidle" });
  await p.getByRole("heading", { name: "Who wins the match?" }).waitFor();
  await cap(p, "winner-market-chart");
  await p.getByRole("button", { name: "Trades", exact: true }).click();
  check(
    "Confirmed engineering trades appear in market history.",
    (await p.getByText(/Engineering test/).count()) >= 6,
  );
  await p.goto(base + "/receipt/" + proof.match, { waitUntil: "networkidle" });
  await p.getByText(/Recomputed assignment digest/).waitFor();
  await cap(p, "verified-receipt");
  await p.goto(base + "/profile");
  await p.getByLabel("Material detail").selectOption("lightweight");
  check(
    "User-selected solid material disables backdrop filtering.",
    await p
      .locator(".nav-shell")
      .evaluate((el) => getComputedStyle(el).backdropFilter === "none"),
  );
  await p.goto(base + "/play");
  await p.getByRole("button", { name: "Football clubs" }).click();
  await p.getByRole("button", { name: "Create practice room" }).click();
  await p.getByRole("button", { name: "Start match" }).click();
  await p.locator(".playing-card.clubs strong").waitFor();
  await cap(p, "active-clubs");
  await p.getByRole("button", { name: "Leave game" }).click();
  await p.getByRole("button", { name: "Confirm leave" }).click();
  await p.waitForURL("**/play");
  check(
    "Solo club practice starts in production and permits voluntary forfeit.",
  );
  await a
    .getByRole("heading", { name: "Deduction phase" })
    .waitFor({ timeout: 145000 });
  await cap(a, "lifeline");
  await a.getByRole("button", { name: "Use lifeline" }).click();
  await a.getByText("Private lifeline", { exact: true }).waitFor();
  check("Round 3 lifeline returned a private answer.");
  await a
    .getByRole("heading", { name: "Final lock-in" })
    .waitFor({ timeout: 145000 });
  await a.getByRole("button", { name: "Lock prediction" }).click();
  await a.getByRole("button", { name: "Confirm lock" }).click();
  await a.getByText(/Prediction locked/).waitFor();
  await a
    .getByRole("heading", { name: "Match results" })
    .waitFor({ timeout: 75000 });
  await cap(a, "match-results");
  await b.getByRole("heading", { name: "Match results" }).waitFor();
  const standings = await a.locator(".standings").innerText();
  check(
    "Five real one-minute rounds reached the same scored result in both browsers.",
    standings === (await b.locator(".standings").innerText()) &&
      standings.includes("1000") &&
      standings.includes("850"),
  );
  check(
    "Persistent navigation returned at results.",
    (await a.locator(".site-header").getAttribute("data-visibility")) ===
      "visible",
  );
  await a.getByRole("button", { name: "Rematch", exact: true }).click();
  await a.getByRole("heading", { name: "The waiting room" }).waitFor();
  check("Rematch returns the same group to a ready lobby.");
  await writeFile(
    dir + "/browser-results.json",
    JSON.stringify(
      {
        at: new Date().toISOString(),
        browser: browser.version(),
        checks,
        errors,
        metrics,
      },
      null,
      2,
    ) + "\n",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
