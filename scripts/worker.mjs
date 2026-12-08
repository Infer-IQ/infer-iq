import { work } from "../src/live/scheduler.ts";
let stopped = false;
process.on("SIGTERM", () => {
  stopped = true;
});
process.on("SIGINT", () => {
  stopped = true;
});
do {
  let settlementAdvanced = false;
  try {
    settlementAdvanced = await work();
  } catch (e) {
    console.error(
      JSON.stringify({ event: "worker_unavailable", type: e.name }),
    );
  }
  if (process.argv.includes("--once")) break;
  if (!settlementAdvanced && !stopped)
    await new Promise((r) => setTimeout(r, 2000));
} while (!stopped);
