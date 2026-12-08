import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const base = "http://127.0.0.1:3142";
const address = "7wsHjN7LQ2GMjDwHp6hZfJZRrPuAPAJAS22kWBxCnmHZ";
const browser = await chromium.launch({ channel: "chrome" });
const report = {
  at: new Date().toISOString(),
  browser: browser.version(),
  layouts: [],
  spectator: null,
  trader: null,
};
try {
  for (const width of [1440, 320])
    for (const theme of ["dark", "light"]) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        colorScheme: theme,
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      for (const path of ["/arena", "/markets"]) {
        const response = await page.goto(base + path);
        assert.equal(response.status(), 200);
        const board = page.getByRole("region", { name: "Live trading" });
        await board.waitFor();
        assert.match(
          await board.innerText(),
          /No funded market is accepting trades|Trading closes in/,
        );
        assert.equal(
          await page.locator("html").getAttribute("data-theme"),
          theme,
        );
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth + 1,
          ),
        );
        if (path === "/arena") {
          const art = page.locator(".agent-strip .dossier-media");
          assert.equal(await art.count(), 5);
          assert.ok(
            await art.evaluateAll((els) =>
              els.every((el) => el.dataset.collection === "proposal"),
            ),
          );
        }
      }
      assert.deepEqual(errors, []);
      report.layouts.push({ width, theme, pages: ["/arena", "/markets"] });
      await page.close();
    }
  const page = await browser.newPage();
  // All four divisions can finish together and enter the scheduler's minute between rounds of fixtures.
  const waitUntil = Date.now() + 75000;
  let room;
  while (!room && Date.now() < waitUntil) {
    const discovery = await (
      await page.request.get(base + "/api/live/discover")
    ).json();
    room = discovery.rooms.find(
      (r) =>
        r.mode === "arena" &&
        r.status === "playing" &&
        r.start + 300000 > Date.now() + 5000,
    );
    if (!room) await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  assert.ok(room, "No live spectator fixture within the scheduling interval.");
  await page.goto(base + "/watch/" + room.code);
  await page.getByRole("heading", { level: 1 }).waitFor();
  const view = await (
    await page.request.get(base + "/api/live/rooms/" + room.code + "?watch=1")
  ).json();
  assert.ok(view.match && !view.match.own && !view.match.result);
  assert.ok(
    view.match.cards.every(
      (c) => Object.keys(c).sort().join(",") === "id,name",
    ),
  );
  report.spectator = {
    code: room.code,
    match: view.match.id,
    candidates: view.match.cards.length,
    visibleClues: view.match.history.length,
  };
  const walletResponse = page.waitForResponse(
    (r) => r.url() === base + "/api/live/portfolio?wallet=" + address,
  );
  await page.goto(base + "/portfolio?address=" + address);
  await page
    .getByText("0.02 devnet SOL", { exact: true })
    .waitFor({ timeout: 35000 });
  assert.match(
    await page.locator(".big-number").innerText(),
    /1,000\s*mock USDC/,
  );
  const snapshot = await (await walletResponse).json();
  assert.equal(snapshot.owner, address);
  assert.equal(snapshot.positions.length, 0);
  const archiveOwner = "4YWqm74QAAxLhe1QHyJGv4PSQJmAhhsg8NLH99sVXB9e";
  const archive = await (
    await page.request.get(base + "/api/live/portfolio?wallet=" + archiveOwner)
  ).json();
  assert.equal(archive.owner, archiveOwner);
  assert.ok(
    archive.closed.length > 0 &&
      archive.closed.every((p) => p.resolved && p.claimable === "0"),
  );
  report.trader = {
    address,
    sol: 0.02,
    mockUSDC: 1000,
    activePositions: snapshot.positions.length,
    priorTraderResolvedPositions: archive.closed.length,
    verification: "Read-only portfolio in an independent Chrome context",
  };
  await writeFile(
    "docs/review/live-review-browser.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
}
