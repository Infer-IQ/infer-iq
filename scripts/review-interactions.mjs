import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import sharp from "sharp";
const [id] = process.argv.slice(2);
if (!id) throw Error("Supply the match ID of an existing review market.");
const base = process.env.PREVIEW_URL || "http://127.0.0.1:3120";
const dir = "docs/review";
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
});
const report = {
  browser: browser.version(),
  match: id,
  origins: [],
  theme: [],
  wallet: null,
};
const save = () =>
  writeFile(dir + "/interactions.json", JSON.stringify(report, null, 2) + "\n");
try {
  for (const hostname of ["localhost", "127.0.0.1"]) {
    const url = new URL(base);
    url.hostname = hostname;
    const ctx = await browser.newContext();
    const post = (origin) =>
      ctx.request.post(url.origin + "/api/live/session", {
        headers: { Origin: origin },
        data: {},
      });
    assert.equal((await post(url.origin)).status(), 200);
    assert.equal((await post("https://example.invalid")).status(), 403);
    const alternate = new URL(url);
    alternate.hostname = hostname === "localhost" ? "127.0.0.1" : "localhost";
    assert.equal((await post(alternate.origin)).status(), 403);
    report.origins.push({
      origin: url.origin,
      sameOrigin: 200,
      foreignOrigin: 403,
      crossAlias: 403,
    });
    await ctx.close();
  }
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto(base, { waitUntil: "networkidle" });
  for (const mode of ["high", "balanced", "lightweight"]) {
    const result = await page.evaluate(async (mode) => {
      document.documentElement.dataset.effects = mode;
      const btn = document.querySelector(".theme-toggle");
      const times = [];
      for (let i = 0; i < 20; i++) {
        await new Promise(requestAnimationFrame);
        const start = performance.now(),
          before = document.documentElement.dataset.theme;
        btn.click();
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
        if (document.documentElement.dataset.theme === before)
          throw Error("Theme did not switch.");
        times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      return {
        mode,
        count: times.length,
        medianMs: times[9],
        p95Ms: times[18],
        filter: getComputedStyle(document.querySelector(".nav-shell"))
          .backdropFilter,
      };
    }, mode);
    report.theme.push(result);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(base + "/markets/" + id);
  await page.getByRole("button", { name: "Clues", exact: true }).click();
  const tabs = page.locator('[aria-label="Inspect participant"] button');
  await tabs.first().waitFor();
  const heap = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Runtime.getHeapUsage")).usedSize;
  };
  const batch = async () =>
    page.evaluate(async () => {
      const buttons = [
        ...document.querySelectorAll(
          '[aria-label="Inspect participant"] button',
        ),
      ];
      const delays = [];
      for (let i = 0; i < 45; i++) {
        const start = performance.now();
        buttons[i % buttons.length].click();
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
        if (buttons[i % buttons.length].getAttribute("aria-pressed") !== "true")
          throw Error("Dossier did not switch.");
        delays.push(performance.now() - start);
      }
      return delays.sort((a, b) => a - b)[42];
    });
  await batch();
  const before = await heap(),
    first = await batch(),
    middle = await heap(),
    second = await batch(),
    after = await heap();
  report.dossier = {
    switchesMeasured: 90,
    heapBytesAfterGC: [before, middle, after],
    p95TwoFrameMs: [first, second],
  };
  const icon = await page.request.get(base + "/favicon.ico");
  report.icon = { status: icon.status(), type: icon.headers()["content-type"] };
  assert.equal(report.icon.status, 200);
  await page.goto(base + "/icon.svg");
  await page.locator("svg").waitFor();
  await page.setViewportSize({ width: 64, height: 64 });
  await sharp(await page.screenshot())
    .webp({ quality: 95 })
    .toFile(dir + "/favicon.webp");
  await save();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/portfolio");
  await page.getByRole("button", { name: "Use browser burner" }).click();
  await page
    .getByText("0 devnet SOL", { exact: true })
    .waitFor({ timeout: 45000 });
  const wallet = await page.locator(".paper code.hash").innerText();
  assert.match(wallet, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
  await page.reload();
  await page.getByText(wallet, { exact: true }).waitFor();
  report.wallet = {
    address: wallet,
    devnetSOL: 0,
    onboarding: "browser burner persisted across reload",
    transactions: 0,
  };
  await sharp(await page.screenshot())
    .webp({ quality: 82 })
    .toFile(dir + "/burner-wallet.webp");
  await save();
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
