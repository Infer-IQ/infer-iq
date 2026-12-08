import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import sharp from "sharp";

// Observe an existing market. This journey only reads chain and match data.
const [id] = process.argv.slice(2);
if (!id) throw Error("Supply the existing match ID.");
const base = process.env.PREVIEW_URL || "http://127.0.0.1:3120";
const dir = "docs/review";
const get = async (path) => {
  const response = await fetch(base + "/api/live/" + path);
  assert.ok(response.ok, path + " " + response.status);
  return response.json();
};
const { job } = await get("book/" + id);
const group = job.groups.find((g) => g.target);
assert.equal(group.legs.length, 15);
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
});
const proof = {
  id,
  code: job.code,
  deadline: job.end,
  checks: [],
  samples: [],
};
const save = () =>
  writeFile(
    dir + "/identity-spectator.json",
    JSON.stringify(proof, null, 2) + "\n",
  );
const screen = async (page, name) =>
  sharp(await page.screenshot())
    .webp({ quality: 82 })
    .toFile(dir + "/" + name + ".webp");
try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 900 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/markets/" + id);
  await page.getByRole("heading", { name: /Who is .* holding/ }).waitFor();
  const outcomes = page
    .getByRole("combobox", { name: /^Outcome/ })
    .locator("option");
  await outcomes.first().waitFor({ state: "attached" });
  assert.equal(await outcomes.count(), 15);
  proof.checks.push(
    "All fifteen candidate contracts are selectable in the production market.",
  );
  const watch = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await watch.goto(base + "/watch/" + job.code);
  const keys = new Set();
  let chartCaptured = false;
  for (;;) {
    const room = await get("rooms/" + job.code + "?watch=1");
    const m = room.match;
    assert.equal(m.id, id);
    if (m.result) {
      assert.equal(m.phase, "results");
      assert.ok(m.result.salt && m.result.assignments[group.target]);
      proof.disclosedAt = room.now;
      assert.ok(room.now >= job.end * 1000);
      break;
    }
    assert.doesNotMatch(
      JSON.stringify(m),
      /"(?:own|salt|assignments|choices|predictions|revisions|intel|locked)":/,
    );
    if (!keys.has(m.phase + m.round)) {
      keys.add(m.phase + m.round);
      assert.equal(
        (await fetch(base + "/api/live/receipts/" + id)).status,
        404,
      );
      proof.samples.push({
        at: room.now,
        phase: m.phase,
        round: m.round,
        clues: m.history.length,
        privateFields: false,
        receiptPublished: false,
      });
      await save();
    }
    if (!chartCaptured && m.phase === "playing" && m.history.length >= 3) {
      await page.locator("svg.price-chart").waitFor();
      await screen(page, "identity-market-live");
      await screen(watch, "spectator-live-mobile");
      await page.getByRole("button", { name: "Clues", exact: true }).click();
      for (const width of [320, 360, 375, 390, 412, 430, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 850 });
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "Market overflow at " + width,
        );
      }
      proof.checks.push(
        "Live clue dossier fits nine viewports from 320 to 1440 CSS pixels.",
      );
      await page.getByRole("button", { name: "Market", exact: true }).click();
      chartCaptured = true;
    }
    if (Date.now() > job.end * 1000 + 120000)
      throw Error("Disclosure was not observed.");
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  assert.deepEqual(errors, []);
  await page.goto(base + "/receipt/" + id);
  await page.getByText(/Recomputed assignment digest matches/).waitFor();
  await screen(page, "identity-receipt");
  proof.checks.push(
    "Public receipt opened after the deadline and its digest matched.",
  );
  await save();
  console.log(JSON.stringify(proof));
} finally {
  await browser.close();
}
