import { chromium } from "playwright";
import { writeFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
const base = process.env.PREVIEW_URL || "http://127.0.0.1:3120";
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto(base, { waitUntil: "networkidle" });
  const report = {
    browser: browser.version(),
    heights: await page
      .locator("main>section")
      .evaluateAll((es) => es.map((e) => [e.className, e.offsetHeight])),
    runs: [],
  };
  const glow =
    ".site-shell::before,.site-shell::after{filter:none;transform:none;background:radial-gradient(closest-side,var(--page-glow-primary),transparent)}.site-shell::after{background:radial-gradient(closest-side,var(--page-glow-secondary),transparent)}";
  const defer =
    "main>section:nth-child(n+3){content-visibility:auto;contain-intrinsic-block-size:auto 650px}";
  const final = process.argv.includes("--final");
  const compact =
    ".hero-world__layer>span,.hero-world__grain,.hero-card__grain{display:none}.hero-world__layer{will-change:auto;transform:none}.hero-card-slot:not([data-state=active]) .hero-card__front{visibility:hidden}.hero-world__lightwash{filter:none}";
  const immediate =
    ".hero-card__face,.hero-card__front,.hero-world__layer,.hero-shell,.nav-shell,.mobile-nav,.theme-toggle,.hero-card-slot,.hero-card,.hero-clues li,.hero-prediction{transition-property:transform,opacity!important}";
  const focused = process.argv.includes("--layers");
  for (const [label, css] of final
    ? [["final", ""]]
    : focused
      ? [
          ["touch surface", compact],
          ["compositor transitions", immediate],
          ["mobile combined", compact + immediate + glow + defer],
        ]
      : [
          ["original", ""],
          ["gradient", glow],
          ["deferred", defer],
          ["combined", glow + defer],
        ]) {
    const sheet = await page.addStyleTag({
      content: css || "/* production styles */",
    });
    const times = await page.evaluate(async () => {
      const a = [];
      for (let i = 0; i < 20; i++) {
        await new Promise(requestAnimationFrame);
        const t = performance.now();
        document.querySelector(".theme-toggle").click();
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
        a.push(performance.now() - t);
      }
      return a.sort((a, b) => a - b);
    });
    report.runs.push({ label, medianMs: times[9], p95Ms: times[18] });
    await sheet.evaluate((e) => e.remove());
  }
  const file = "docs/review/theme-profile.json";
  if (final) {
    await page.evaluate(() => {
      window.themeEvents = [];
      const observer = new PerformanceObserver((list) => {
        for (const event of list.getEntries())
          if (event.interactionId && event.target?.closest(".theme-toggle"))
            window.themeEvents.push([event.interactionId, event.duration]);
      });
      observer.observe({ type: "event", durationThreshold: 16 });
    });
    for (let i = 0; i < 20; i++) {
      await page.locator(".theme-toggle").tap();
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(done)),
          ),
      );
    }
    report.trustedTap = await page.evaluate(() => {
      const events = new Map();
      for (const [id, ms] of window.themeEvents)
        events.set(id, Math.max(events.get(id) || 0, ms));
      const times = [...events.values()].sort((a, b) => a - b);
      return {
        sent: 20,
        measured: times.length,
        thresholdMs: 16,
        medianMs: times[Math.ceil(times.length / 2) - 1] ?? null,
        p75Ms: times[Math.ceil(times.length * 0.75) - 1] ?? null,
        p95Ms: times[Math.ceil(times.length * 0.95) - 1] ?? null,
      };
    });
  }
  if ((focused || final) && existsSync(file)) {
    const prior = JSON.parse(await readFile(file, "utf8"));
    report.runs = [
      ...prior.runs.filter(
        (r) => !report.runs.some((t) => t.label === r.label),
      ),
      ...report.runs,
    ];
  }
  await writeFile(file, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
