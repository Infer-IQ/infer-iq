import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

// A captioned walkthrough assembled from the real production browser captures.
const shots = [
  [
    "desktop-light",
    "HOW SURE ARE YOU?",
    "Everyone holds a different football identity. Read public clues and decide when to lock.",
  ],
  [
    "active-players",
    "Choose what to reveal.",
    "Two independent browser sessions share a table. Each player receives four truthful clue options.",
  ],
  [
    "locked-mobile",
    "Commit to a read.",
    "A correct early lock earns more. A wrong confident lock costs points. The server keeps private reads apart.",
  ],
  [
    "infer-five",
    "Meet THE INFER 5.",
    "Five distinct strategies choose clues, use private lifelines and lock predictions from the evidence available to their own seat.",
  ],
  [
    "spectator-live-mobile",
    "Watch the agents play.",
    "VANTIQ, QUANTIQ and RAZIQ played five one-minute rounds. Spectators saw public clues as they appeared.",
  ],
  [
    "identity-market-live",
    "Who is VANTIQ holding?",
    "Fifteen candidates, fifteen funded pm-AMM legs. The chart records onchain prices alongside public reveals.",
  ],
  [
    "identity-receipt",
    "Open the commitment.",
    "After the deadline, the assignment digest matched. VANTIQ held John Terry. QUANTIQ won the game.",
  ],
  [
    "verified-receipt",
    "Follow the settlement.",
    "Two real devnet market groups reached redemption. Both receipts, every funded leg and the verifier ship with the review build.",
  ],
];
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
  });
  const frames = await Promise.all(
    shots.map(async ([file, title, caption]) => ({
      url:
        "data:image/webp;base64," +
        (await readFile("docs/review/" + file + ".webp")).toString("base64"),
      title,
      caption,
    })),
  );
  const video = await page.evaluate(async (frames) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext("2d", { alpha: false });
    const images = await Promise.all(
      frames.map(async (f) => {
        const img = new Image();
        img.src = f.url;
        await img.decode();
        return img;
      }),
    );
    const wrap = (value, x, y, width, line) => {
      let row = "";
      for (const word of value.split(" ")) {
        const next = row ? row + " " + word : word;
        if (row && ctx.measureText(next).width > width) {
          ctx.fillText(row, x, y);
          row = word;
          y += line;
        } else row = next;
      }
      ctx.fillText(row, x, y);
      return y + line;
    };
    const draw = (i) => {
      ctx.fillStyle = "#1c131a";
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = "#e2b498";
      ctx.font = "600 16px Arial";
      ctx.fillText("INFER-IQ   /   DEVNET DEMO", 36, 54);
      ctx.fillStyle = "#fff1de";
      ctx.font = "42px Georgia";
      const top = wrap(frames[i].title, 36, 209, 329, 50);
      ctx.fillStyle = "#ded4cc";
      ctx.font = "22px Arial";
      wrap(frames[i].caption, 36, top + 24, 325, 32);
      ctx.fillStyle = "#a8979d";
      ctx.font = "16px Arial";
      ctx.fillText("Production review build · Test funds", 36, 662);
      const img = images[i],
        scale = Math.min(861 / img.width, 614 / img.height);
      const w = img.width * scale,
        h = img.height * scale,
        x = 387 + (861 - w) / 2,
        y = 52 + (614 - h) / 2;
      ctx.drawImage(img, x, y, w, h);
      ctx.fillStyle = "#54363e";
      ctx.fillRect(36, 688, 1208, 3);
      ctx.fillStyle = "#dbb995";
      ctx.fillRect(36, 688, (1208 * (i + 1)) / images.length, 3);
    };
    draw(0);
    const stream = canvas.captureStream(10),
      mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm;codecs=vp8";
    const rec = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 1500000,
      }),
      parts = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    const finished = new Promise((r) => (rec.onstop = r));
    rec.start(1000);
    for (let i = 0; i < images.length; i++) {
      draw(i);
      await new Promise((r) => setTimeout(r, 5500));
    }
    draw(images.length - 1);
    await new Promise((r) => setTimeout(r, 150));
    rec.stop();
    await finished;
    stream.getTracks().forEach((t) => t.stop());
    const blob = new Blob(parts, { type: mimeType }),
      v = document.createElement("video");
    v.muted = true;
    v.src = URL.createObjectURL(blob);
    await new Promise((r, j) => {
      v.onloadeddata = r;
      v.onerror = () => j(Error("Encoded movie could not be decoded."));
    });
    if (v.videoWidth !== 1280 || v.videoHeight !== 720)
      throw Error("Unexpected video dimensions.");
    const reader = new FileReader();
    const data = new Promise(
      (r) => (reader.onload = () => r(reader.result.split(",")[1])),
    );
    reader.readAsDataURL(blob);
    return await data;
  }, frames);
  await writeFile(
    "docs/review/infer-iq-demo.webm",
    Buffer.from(video, "base64"),
  );
  console.log(
    "Wrote 1280 × 720 captioned production walkthrough (eight scenes).",
  );
} finally {
  await browser.close();
}
