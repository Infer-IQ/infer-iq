import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";

const [stage = "after", base = "http://127.0.0.1:3100"] = process.argv.slice(2);
const directory = "docs/review";
await mkdir(directory, { recursive: true });
const localChrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    (existsSync(localChrome) ? localChrome : undefined),
});
const records = [];
try {
  for (const route of ["/", "/play"]) {
    for (let run = 0; run < 3; run++) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        colorScheme: "dark",
        isMobile: true,
        hasTouch: true,
        serviceWorkers: "block",
      });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 65,
        downloadThroughput: 200000,
        uploadThroughput: 90000,
      });
      await page.addInitScript(() => {
        window.metrics = { lcp: 0, cls: 0, longTasks: 0 };
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) window.metrics.lcp = e.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
        new PerformanceObserver((list) => {
          for (const e of list.getEntries())
            if (!e.hadRecentInput) window.metrics.cls += e.value;
        }).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver((list) => {
          window.metrics.longTasks += list.getEntries().length;
        }).observe({ type: "longtask", buffered: true });
      });
      await page.goto(base + route, { waitUntil: "networkidle" });
      await page.bringToFront();
      await page
        .waitForFunction(() => window.metrics.lcp > 0, null, { timeout: 2500 })
        .catch(() => {});
      const record = await page.evaluate(() => ({
        ...window.metrics,
        lcp: window.metrics.lcp || null,
        jsBytes: performance
          .getEntriesByType("resource")
          .filter((r) => r.name.split("?")[0].endsWith(".js"))
          .reduce((n, r) => n + r.transferSize, 0),
        overflow: document.documentElement.scrollWidth > innerWidth,
      }));
      records.push({ route, run: run + 1, ...record });
      if (!run)
        await sharp(await page.screenshot())
          .webp({ quality: 82 })
          .toFile(
            directory +
              "/" +
              stage +
              (route === "/" ? "-home" : "-play") +
              "-mobile.webp",
          );
      await context.close();
    }
  }
  await writeFile(
    directory + "/" + stage + "-metrics.json",
    JSON.stringify({ browser: browser.version(), records }, null, 2) + "\n",
  );
  console.table(records);
  if (stage === "before") {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    await page.goto(base, { waitUntil: "networkidle" });
    await sharp(await page.screenshot())
      .webp()
      .toFile(directory + "/before-desktop.webp");
    await page.goto(base + "/play");
    console.log(
      "Baseline controls",
      await page.getByRole("button").allTextContents(),
    );
    await page
      .getByRole("button", { name: /practice/i })
      .first()
      .click();
    await page.waitForURL("**/play/room/**");
    console.log(
      "Lobby controls",
      await page.getByRole("button").allTextContents(),
    );
    await page.getByRole("button", { name: /start/i }).last().click();
    await page.waitForTimeout(600);
    console.log((await page.locator("main").innerText()).slice(0, 2200));
    await sharp(await page.screenshot())
      .webp()
      .toFile(directory + "/before-match.webp");
  }
} finally {
  await browser.close();
}
