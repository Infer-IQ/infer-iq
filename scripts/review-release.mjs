import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import sharp from "sharp";

const base = process.env.PREVIEW_URL || "http://127.0.0.1:3120";
const match = "67ac72b0-268e-48c2-af9f-9eef647d40d9";
const wallet = "4YWqm74QAAxLhe1QHyJGv4PSQJmAhhsg8NLH99sVXB9e";
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
});
const report = {
  at: new Date().toISOString(),
  browser: browser.version(),
  layouts: [],
  cards: [],
  errors: [],
};
const capture = async (target, name) =>
  sharp(await target.screenshot())
    .webp({ quality: 86 })
    .toFile("docs/review/" + name + ".webp");
const noOverflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
try {
  const resume = process.argv.includes("--archive");
  const landingOnly = process.argv.includes("--landing");
  const checkpoint = ".infer-iq/release-layout.json";
  if (resume)
    Object.assign(report, JSON.parse(await readFile(checkpoint, "utf8")));
  if (landingOnly) {
    Object.assign(
      report,
      JSON.parse(await readFile("docs/review/release-checks.json", "utf8")),
    );
    report.layouts = [];
    report.landingCheckedAt = new Date().toISOString();
  }
  for (const width of resume ? [] : [320, 390, 768, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: width < 700 ? 844 : 940 },
      isMobile: width < 700,
      hasTouch: width < 700,
      colorScheme: "dark",
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => report.errors.push(e.message));
    await page.goto(base, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /theme active/i }).waitFor();
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").innerText(), "Skip to content");
    await page.keyboard.press("Enter");
    assert.equal(
      await page.locator(":focus").getAttribute("id"),
      "app-content",
    );
    await page.evaluate(() => {
      window.fan = [...document.querySelectorAll("button.hero-card")];
      window.scrollTo(0, 0);
    });
    for (const theme of ["dark", "light"]) {
      if (theme === "light") await page.locator(".theme-toggle").click();
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        theme,
      );
      const card = page
        .locator("button.hero-card")
        .nth(theme === "dark" ? 0 : 1);
      await card.scrollIntoViewIfNeeded();
      // Fanned cards overlap at the centre. Tap a genuinely exposed part of the chosen card.
      const point = await card.evaluate((button) => {
        const box = button.getBoundingClientRect();
        for (const margin of [12, 6]) {
          for (
            let y = Math.max(0, box.top) + margin;
            y < Math.min(innerHeight, box.bottom) - margin;
            y += 6
          ) {
            for (
              let x = Math.max(0, box.left) + margin;
              x < Math.min(innerWidth, box.right) - margin;
              x += 6
            ) {
              if (
                [
                  [0, 0],
                  [-margin, 0],
                  [margin, 0],
                  [0, -margin],
                  [0, margin],
                ].every(
                  ([dx, dy]) =>
                    document
                      .elementFromPoint(x + dx, y + dy)
                      ?.closest("button.hero-card") === button,
                )
              )
                return { x, y };
            }
          }
        }
        return null;
      });
      assert(point, "The selected hero card needs an exposed hit target");
      if (width < 700) await page.touchscreen.tap(point.x, point.y);
      else await page.mouse.click(point.x, point.y);
      assert.equal(await card.getAttribute("aria-pressed"), "true");
      assert.equal(
        await page.locator("#hero-title").innerText(),
        "HOW SURE ARE YOU?",
      );
      assert(
        await page
          .getByText(
            "Read the clues. Control what you reveal. Lock your prediction before everyone else.",
            { exact: true },
          )
          .isVisible(),
      );
      assert(
        await page.evaluate(
          () =>
            window.fan.length === 3 &&
            window.fan.every(
              (card, i) =>
                card === document.querySelectorAll("button.hero-card")[i],
            ),
        ),
      );
      assert(await noOverflow(page), "Landing overflows at " + width);
      if (width === 1440 && theme === "light") {
        await page.reload({ waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
        await capture(page, "final-home-desktop-light");
      }
      report.layouts.push({
        width,
        theme,
        stableHeroCards: 3,
        overflow: false,
        keyboardSkip: true,
      });
    }
    if (width === 320) {
      await page.getByRole("button", { name: "Open navigation menu" }).click();
      await page
        .getByRole("navigation", { name: "Mobile navigation" })
        .getByRole("link")
        .first()
        .waitFor();
      await page.getByRole("button", { name: "Close navigation menu" }).click();
      await page.emulateMedia({ reducedMotion: "reduce" });
      const cdp = await context.newCDPSession(page);
      await cdp.send("Emulation.setEmulatedMedia", {
        features: [
          { name: "prefers-reduced-motion", value: "reduce" },
          { name: "prefers-reduced-transparency", value: "reduce" },
        ],
      });
      const filter = await page
        .locator(".nav-shell")
        .evaluate((el) => getComputedStyle(el).backdropFilter);
      assert.equal(filter, "none");
      report.accessibility = {
        mobileMenu: true,
        reducedTransparencyBackdrop: filter,
        reducedMotionMedia: await page.evaluate(
          () => matchMedia("(prefers-reduced-motion: reduce)").matches,
        ),
      };
      assert(report.accessibility.reducedMotionMedia);
    }
    if (!landingOnly && (width === 390 || width === 1440)) {
      const deck = width === 390 ? "players" : "clubs";
      await page.goto(base + "/play");
      if (width === 390) await page.locator(".theme-toggle").click();
      await page.getByRole("button", { name: "Football " + deck }).click();
      await page.getByRole("button", { name: "2 seats" }).click();
      await page.getByRole("button", { name: /Create practice room/ }).click();
      await page.getByRole("button", { name: "Start match" }).click();
      const face = page.locator(".playing-card." + deck);
      await face.waitFor();
      const engraving = await face.locator(".card-year").innerText();
      assert.match(
        engraving,
        deck === "clubs" ? /Founded \d{4}/i : /Born \d{4}/i,
      );
      assert.match(await face.locator(".card-initials").innerText(), /\S/);
      await capture(face, "final-" + deck + "-card");
      await page.getByText("Opponent cards", { exact: true }).click();
      const back = page.locator(".playing-card.concealed");
      assert.equal(await back.locator("strong").textContent(), "Hidden card");
      assert.equal(
        await back.locator(".card-initials, .card-year, img").count(),
        0,
      );
      assert(await noOverflow(page), "Match overflows at " + width);
      report.cards.push({
        deck,
        width,
        theme: await page.locator("html").getAttribute("data-theme"),
        genericOpponentBack: true,
        engravedYear: true,
      });
      await page.getByRole("button", { name: "Leave game" }).click();
      await page.getByRole("button", { name: "Confirm leave" }).click();
      await page.waitForURL("**/play");
    }
    await context.close();
  }
  if (!resume) await writeFile(checkpoint, JSON.stringify(report));
  if (landingOnly) {
    assert.deepEqual(report.errors, []);
    await writeFile(
      "docs/review/release-checks.json",
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report.layouts));
  } else {
    const archiveContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await archiveContext.newPage();
    page.on("pageerror", (e) => report.errors.push(e.message));
    await page.goto(base + "/markets/" + match);
    const options = page.getByRole("combobox", { name: /^Outcome/ });
    await options.waitFor();
    assert.equal(await options.locator("option").count(), 15);
    for (const [label, side] of [
      ["John Terry", "YES"],
      ["Iker Casillas", "NO"],
    ]) {
      await options.selectOption({ label });
      await page
        .getByText("Settled to " + side + ".", { exact: true })
        .waitFor();
    }
    await page
      .getByRole("button", { name: /first observation after round 1 reveal/ })
      .click();
    await page.getByText("Information at this price", { exact: true }).click();
    const evidence = page
      .locator("details[open]")
      .filter({ hasText: "Information at this price" });
    const revealed = await evidence.locator("p").count();
    assert.equal(revealed, 3);
    assert(await noOverflow(page), "Market overflows on mobile");
    await page.getByRole("button", { name: "Positions", exact: true }).click();
    await page
      .getByRole("heading", { name: "Your positions in this match" })
      .waitFor();
    await page.getByRole("button", { name: "Trades", exact: true }).click();
    const trader = page.getByRole("link", { name: /Wallet ↗/ });
    assert.equal(await trader.count(), 3);
    await trader.first().click();
    await page.waitForURL("**/portfolio?address=" + wallet);
    await page
      .getByRole("heading", { name: "Closed positions" })
      .waitFor({ timeout: 50000 });
    const positions = page
      .locator(".paper")
      .filter({ has: page.getByRole("heading", { name: "Closed positions" }) });
    const settled = await positions.locator("p").allInnerTexts();
    assert.equal(settled.length, 2);
    assert(settled.some((row) => row.includes("Realized -0.090256")));
    assert(settled.some((row) => row.includes("Realized -0.126187")));
    assert.equal(
      await page
        .getByRole("button", {
          name: /Request test funds|Claim all|Connect Phantom/i,
        })
        .count(),
      0,
    );
    await page.getByText("Confirmed wallet activity", { exact: true }).click();
    assert.equal(await page.locator("details[open] a.event-row").count(), 10);
    assert(await noOverflow(page), "Portfolio overflows on mobile");
    await capture(page, "portfolio-settled");
    report.archive = {
      match,
      outcomes: 15,
      johnTerry: "YES",
      ikerCasillas: "NO",
      roundOnePublicClues: revealed,
      identityReceipts: 3,
    };
    report.portfolio = {
      address: wallet,
      closed: settled,
      confirmedReceipts: 10,
      readOnly: true,
    };
    // Exercise the pre-signing guard using only a public address. This test never supplies a signer.
    await page.evaluate(
      (address) =>
        localStorage.setItem(
          "infer-iq/wallet-choice",
          JSON.stringify({ address, mode: "phantom" }),
        ),
      wallet,
    );
    const otherTab = await page.context().newPage();
    await otherTab.goto(base + "/play");
    await otherTab.evaluate(
      () =>
        new Promise((ready) => {
          void navigator.locks.request(
            "infer-iq/devnet-pending/v1",
            () =>
              new Promise((release) => {
                window.finishReviewLock = release;
                ready();
              }),
          );
        }),
    );
    await page.goto(base + "/portfolio");
    await page.getByRole("button", { name: "Refresh / reconcile" }).click();
    await page.getByText(/A wallet action is already in progress/).waitFor();
    await otherTab.evaluate(() => window.finishReviewLock());
    await otherTab.close();
    await page.getByRole("button", { name: "Refresh / reconcile" }).click();
    await page
      .getByText("Balances refreshed.", { exact: true })
      .waitFor({ timeout: 45000 });
    report.walletConcurrency = {
      simulatedWalletSelection: true,
      otherTabLockBlocked: true,
      refreshAfterRelease: true,
      signedTransactions: 0,
    };
    await page.evaluate(() =>
      localStorage.removeItem("infer-iq/wallet-choice"),
    );
    const boundary = await fetch(base + "/api/live/session", {
      method: "POST",
      headers: { Origin: base, "Content-Type": "application/json" },
      duplex: "half",
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              JSON.stringify({ label: "a".repeat(8192) }),
            ),
          );
          controller.close();
        },
      }),
    });
    assert.equal(boundary.status, 413);
    report.api = { streamedCommandOver8KiB: boundary.status };
    await page.goto(base + "/arena/IQ-01");
    await page
      .getByRole("heading", { name: "Unrated match receipts" })
      .waitFor();
    assert((await page.locator('a[href^="/receipt/"]').count()) > 0);
    await page.goto(base + "/profile");
    await page.getByRole("heading", { level: 1 }).waitFor();
    assert(await noOverflow(page), "Profile overflows on mobile");
    const icon = await page.request.get(base + "/favicon.ico");
    assert.equal(icon.status(), 200);
    assert.match(icon.headers()["content-type"], /icon/);
    report.favicon = {
      status: icon.status(),
      type: icon.headers()["content-type"],
    };
    assert.deepEqual(report.errors, []);
    await writeFile(
      "docs/review/release-checks.json",
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log(JSON.stringify(report));
  }
} finally {
  await browser.close();
}
