import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.PREVIEW_URL || "http://127.0.0.1:3120";
const channel = process.argv[2] || "msedge";
const identity = "67ac72b0-268e-48c2-af9f-9eef647d40d9";
const winner = "e709b477-dd5d-415f-83df-078ddd680f90";
const wallet = "4YWqm74QAAxLhe1QHyJGv4PSQJmAhhsg8NLH99sVXB9e";
const browser = await chromium.launch({ channel });
const report = {
  checkedAt: new Date().toISOString(),
  channel,
  version: browser.version(),
  routes: [],
  errors: [],
};
try {
  const discovery = await (await fetch(base + "/api/live/discover")).json();
  const routes = [
    "/",
    "/play",
    "/arena",
    "/arena/IQ-01",
    "/rankings",
    "/markets",
    "/markets/" + identity,
    "/markets/" + winner,
    "/receipt/" + identity,
    "/profile",
    "/portfolio?address=" + wallet,
  ];
  if (discovery.rooms.length) routes.push("/watch/" + discovery.rooms[0].code);
  for (const [width, theme] of [
    [320, "dark"],
    [1440, "light"],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      colorScheme: theme,
      hasTouch: width === 320,
      isMobile: width === 320,
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => report.errors.push(e.message));
    page.on("response", (r) => {
      if (r.url().startsWith(base + "/_next/static/") && r.status() >= 400)
        report.errors.push(r.status() + " " + new URL(r.url()).pathname);
    });
    for (const route of routes) {
      const response = await page.goto(base + route, {
        waitUntil: "networkidle",
      });
      assert.equal(response?.status(), 200, route);
      await page.getByRole("heading", { level: 1 }).first().waitFor();
      if (route.startsWith("/portfolio"))
        await page
          .getByRole("heading", { name: "Closed positions" })
          .waitFor({ timeout: 45000 });
      if (route.startsWith("/markets/"))
        await page.getByRole("combobox", { name: /^Outcome/ }).waitFor();
      const view = await page.evaluate(() => ({
        theme: document.documentElement.dataset.theme,
        width: innerWidth,
        documentWidth: document.documentElement.scrollWidth,
      }));
      assert.equal(view.theme, theme);
      assert(
        view.documentWidth <= width && view.width === width,
        route + " overflows at " + width + ": " + JSON.stringify(view),
      );
      report.routes.push({ route, width, theme, status: response.status() });
    }
    await context.close();
  }
  assert.deepEqual(report.errors, []);
  await writeFile(
    "docs/review/" + channel + "-routes.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    channel,
    report.version,
    report.routes.length,
    "route/theme checks passed.",
  );
} finally {
  await browser.close();
}
