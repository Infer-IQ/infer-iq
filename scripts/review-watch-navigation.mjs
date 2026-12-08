import assert from "node:assert/strict";
import { expect } from "@playwright/test";

export async function checkWatchNavigation({
  setup,
  base,
  fixtures,
  archive,
  capture,
  appendObservation,
}) {
  const layouts = [],
    transitions = [];
  for (const [size, width, theme] of [
    [2, 1440, "dark"],
    [3, 390, "light"],
    [4, 320, "dark"],
    [5, 1440, "light"],
  ]) {
    const { context, page } = await setup(width, theme);
    const id = "ticket-ui-" + size + "-OPEN",
      f = fixtures.get(id),
      group = f.groups[1],
      outcome = group.legs[2];
    const watch = base + "/watch/" + f.job.code + "?match=" + id;
    await page.goto(watch);
    const cta = page.getByRole("link", { name: "Trade this battle" });
    await expect(cta).toBeVisible();
    const watchClock = page.getByLabel("Trading time remaining");
    await expect(watchClock).toHaveText(/\d+:\d{2} remaining/);
    const height = await cta.boundingBox();
    assert.ok(height.y >= 0 && height.y + height.height < 900);
    await cta.focus();
    await expect(cta).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Market type")).toHaveValue("winner");
    assert.equal(new URL(page.url()).pathname, "/markets/" + id);
    await page.getByRole("link", { name: "Watch live battle" }).click();
    await expect(cta).toBeVisible();
    await page
      .getByRole("link", { name: /Trade Identity/ })
      .first()
      .click();
    await expect(page.getByLabel("Market type")).toHaveValue("identity");
    await page.getByLabel("Candidate identity").selectOption(outcome.address);
    const back = page.getByRole("link", { name: "Watch live battle" });
    const reciprocal = new URL(await back.getAttribute("href"), base);
    assert.equal(reciprocal.searchParams.get("outcome"), outcome.address);
    await back.click();
    await expect(cta).toBeVisible();
    assert.equal(new URL(page.url()).pathname, "/watch/" + f.job.code);
    await expect(cta).toHaveAttribute(
      "href",
      "/markets/" + id + "?group=" + group.id + "&outcome=" + outcome.address,
    );
    await page.goBack();
    await expect(page.getByLabel("Candidate identity")).toHaveValue(
      outcome.address,
    );
    await back.click();
    await expect(cta).toBeVisible();
    assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    const scroll = await page.evaluate(() => {
      scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      });
      return window.scrollY;
    });
    if (scroll > 0) {
      const box = await cta.boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height < 900);
    }
    layouts.push({
      size,
      width,
      theme,
      keyboard: true,
      sticky: true,
      overflow: false,
      outcomeRestored: true,
    });
    await context.close();
  }
  const { page, context } = await setup(390, "dark");
  for (const [phase, status] of [
    ["INITIALIZING", "Preparing markets"],
    ["CLOSED", "Market closed"],
    ["RESOLVING", "Settling on Solana"],
    ["CLAIMABLE", "Settled"],
  ]) {
    const f = fixtures.get("ticket-ui-2-" + phase);
    await page.goto(base + "/watch/" + f.job.code + "?match=" + f.job.match);
    await expect(
      page.locator(".watch-trade-bar").getByRole("status"),
    ).toHaveText(status);
    await expect(
      page.getByRole("link", { name: "Trade this battle" }),
    ).toHaveCount(0);
    if (phase === "CLAIMABLE") {
      await expect(
        page.getByRole("link", { name: "View settled markets" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Your positions and claims" }),
      ).toHaveAttribute("href", "/portfolio");
    } else await expect(page.locator(".watch-trade-bar button")).toBeDisabled();
    transitions.push(status);
  }
  await page.goto(base + "/watch/QA2OPEN?match=ticket-ui-5-OPEN");
  await expect(
    page.getByRole("link", { name: "Trade this battle" }),
  ).toHaveCount(0);
  await expect(page.getByText("404", { exact: true })).toBeVisible();
  // The clock advances locally through the deadline even if the worker has not published its next state.
  const target = "ticket-ui-2-OPEN";
  await page.route("**/api/live/market-summary/" + target, async (route) => {
    const res = await route.fetch(),
      summary = await res.json();
    await route.fulfill({
      json: { ...summary, serverNow: summary.end * 1000 - 2300 },
    });
  });
  await page.goto(base + "/watch/QA2OPEN?match=" + target);
  await expect(
    page.getByRole("link", { name: "Trade this battle" }),
  ).toBeVisible();
  await expect(page.locator(".watch-trade-bar").getByRole("status")).toHaveText(
    "Market closed",
    { timeout: 6000 },
  );
  await expect(page.locator(".watch-trade-bar button")).toBeDisabled();
  await context.close();
  const deepLink = await setup(1280, "dark");
  try {
    const p = deepLink.page;
    const id = archive.job.match, group = archive.job.groups.find(g => g.target);
    const saved = group.legs.find(l => l.label === "Paul Scholes");
    await p.goto(base + "/markets/" + id + "?group=" + group.id);
    await p.getByLabel("Candidate identity").selectOption(saved.address);
    await p.getByRole("region", {name:"Price history and clues"}).getByRole("button", {name:/^NO/}).click();
    await p.getByRole("link", {name:/View battle result/}).click();
    await expect(p.getByRole("link", {name:/View settled markets/})).toHaveAttribute("href", new RegExp(saved.address));
    await p.goBack();
    await expect(p.getByLabel("Candidate identity")).toHaveValue(saved.address);
  } finally { await deepLink.context.close(); }
  const charts = [];
  for (const [width, theme] of [
    [1440, "dark"],
    [390, "light"],
  ]) {
    const { page: p, context: c } = await setup(width, theme);
    await p.goto(base + "/markets/" + archive.job.match + "?group=winner");
    const chart = p.getByRole("region", { name: "Price history and clues" }),
      field = chart.getByRole("group", { name: /observed price chart/ });
    await expect(
      chart.getByRole("heading", { name: "Price history" }),
    ).toBeVisible();
    await expect(chart.locator(".history-scale")).toContainText("100¢");
    await expect(chart.getByText(/recorded price was flat/)).toBeVisible();
    await chart.getByRole("button", { name: /^NO/ }).click();
    await expect(
      p.getByRole("radio", { name: "NO", exact: true }),
    ).toBeChecked();
    await field.scrollIntoViewIfNeeded();
    const box = await field.boundingBox();
    if (width < 700) {
      const devtools = await c.newCDPSession(p);
      for (const [phase, x] of [
        ["touchStart", 0.1],
        ["touchMove", 0.45],
        ["touchEnd", 0],
      ])
        await devtools.send("Input.dispatchTouchEvent", {
          type: phase,
          touchPoints: x
            ? [{ x: box.x + box.width * x, y: box.y + box.height * 0.5 }]
            : [],
        });
      await devtools.detach();
    } else
      await p.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5);
    await expect(chart.locator(".history-tooltip")).toBeVisible();
    const slider = chart.getByRole("slider", { name: "Inspect observation" });
    await slider.focus();
    await p.keyboard.press("Home");
    await expect(slider).toHaveValue("0");
    const first = archive.observations
      .filter((o) => o.market === archive.job.groups[0].legs[0].address)
      .sort((a, b) => a.at - b.at)[0];
    await expect(chart.locator(".history-readout time")).toHaveAttribute(
      "datetime",
      new Date(first.at).toISOString(),
    );
    const marker = chart
      .getByRole("group", { name: "Public clue events" })
      .getByRole("button")
      .first();
    await marker.click();
    const clue = archive.archive.match.history[0];
    await expect(chart.locator(".history-readout")).toContainText(clue.text);
    await expect(chart.locator(".history-readout")).toContainText(
      archive.archive.seats.find((s) => s.id === clue.target).name,
    );
    assert.ok(
      !(await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      )),
    );
    const plottedMarker = field.getByRole("button", { name: /^Round 1 public clues/ });
    await expect(plottedMarker).toHaveAttribute("aria-pressed", "true");
    await plottedMarker.click();
    await expect(marker).toHaveAttribute("aria-pressed", "false");
    await plottedMarker.focus();
    await p.keyboard.press("Enter");
    await expect(marker).toHaveAttribute("aria-pressed", "true");
    await expect(chart.locator(".history-readout")).toContainText(clue.text);
    await capture(chart, "price-history-" + theme + ".png");
    await p.getByLabel("Market type").selectOption("identity");
    await expect(chart.locator("header")).toContainText(
      archive.job.groups[1].legs[0].label,
    );
    await p.goto(base + "/markets/ticket-ui-3-OPEN");
    await expect(chart.getByText(/One observation recorded/)).toBeVisible();
    await expect(chart.locator(".history-line")).toHaveCount(0);
    if(width===390){
      await appendObservation();
      await p.evaluate(()=>window.dispatchEvent(new Event("online")));
      await expect(chart.getByText(/flat across 2 observations/)).toBeVisible({timeout:15000});
    }
    await p.locator('.ticket-side[data-side="NO"]').click();
    await expect(chart.getByRole("button", { name: /^NO/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await p.getByLabel("Participating agent").selectOption({ index: 1 });
    await expect(chart.getByText(/No price observations/)).toBeVisible();
    charts.push({
      width,
      theme,
      flat: true,
      single: true,
      empty: true,
      source: "Settled duel and isolated live fixture",
      inspection: width < 700 ? "touch drag" : "mouse hover",
      keyboard: true,
      plottedClueSelection: true,
      liveAppendVerified: width === 390,
    });
    await c.close();
  }
  return {
    charts,
    layouts,
    transitions,
    crossMatchRejected: true,
    deadlineLock: true,
    directSettledLinkBack: true,
    realTransactions: 0,
  };
}
