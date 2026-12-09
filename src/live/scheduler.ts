import { randomInt, randomUUID } from "node:crypto";
import { database, write } from "./db.ts";
import { begin, makeRoom, makeSeat, shuffled } from "./engine.ts";
import {
  ARENA_SIZES,
  arenaSize,
  continuousMarkets,
  fundingLimits,
  type ArenaSize,
  type Fixture,
} from "./formats.ts";
import { advance, newCode, readRoom, save } from "./service.ts";
import { agents } from "./profiles.ts";
import { reviewKey, reviewRequest } from "../markets/review.ts";
import {
  admissionsPaused,
  AttemptLimit,
  AwaitingConfirmation,
  day,
} from "../markets/operations.ts";

type Rotation = {
  queue: Fixture[];
  remaining: Partial<Record<ArenaSize, string[][]>>;
  nextFunded: number;
};

function nextFixture(
  rotation: Rotation,
  size: ArenaSize,
  after: number,
  last: string[] = [],
): Fixture {
  let combinations = rotation.remaining[size];
  if (!combinations?.length) {
    combinations = [];
    for (let mask = 1; mask < 1 << agents.length; mask++) {
      const ids = agents.filter((_, i) => mask & (1 << i)).map((a) => a.id);
      if (ids.length === size) combinations.push(ids);
    }
    combinations = shuffled(combinations);
    const lastKey = [...last].sort().join("/");
    if (combinations.length > 1 && combinations.at(-1)!.join("/") === lastKey)
      combinations.reverse();
    rotation.remaining[size] = combinations;
  }
  return { size, roster: shuffled(combinations.pop()!), after };
}

export async function schedule(now = Date.now(), affordable?: ArenaSize[]) {
  await write(async (tx) => {
    const live = await tx.execute(
      "SELECT code FROM rooms WHERE status='playing' ORDER BY updated LIMIT 80",
    );
    for (const row of live.rows)
      await advance(tx, await readRoom(tx, String(row.code)), now);
    const store = (key: string, value: unknown) =>
      tx.execute({
        sql: "INSERT INTO operations VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE operations.value<>excluded.value",
        args: [key, JSON.stringify(value)],
      });
    await store("heartbeat", now);
    if (process.env.INFER_ARENA === "off") {
      await store("schedule", {
        state: "Scheduling paused",
        nextAt: null,
        fixtures: [],
      });
      return;
    }
    const limits = fundingLimits();
    const continuous = continuousMarkets();
    const rotationKey = continuous ? "continuous-rotation" : "arena-rotation";
    if (
      continuous &&
      (limits.lead >= limits.cadence ||
        limits.minimumWindow >= limits.cadence ||
        3 * limits.stagger >= limits.cadence)
    )
      throw Error(
        "Successor lead, minimum window and combined division stagger must fit the cadence.",
      );
    const previous = (
      await tx.execute({
        sql: "SELECT value FROM operations WHERE key=?",
        args: [rotationKey],
      })
    ).rows[0];
    const rotation: Rotation = previous
      ? JSON.parse(String(previous.value))
      : { queue: [], remaining: {}, nextFunded: 2 };
    if (!rotation.queue.length)
      rotation.queue = ARENA_SIZES.map((s, i) =>
        nextFixture(
          rotation,
          s,
          now + (continuous ? i * limits.stagger * 1000 : 0),
        ),
      );
    const active = await tx.execute(
      "SELECT json_extract(r.body,'$.size') size, r.status='preparing' AND m.match IS NULL unpriced FROM rooms r LEFT JOIN markets m ON m.match=json_extract(r.body,'$.game.id') WHERE r.mode='arena' AND (r.status IN ('preparing','playing') OR m.state NOT IN ('CLAIMABLE','CANCELLED','FAILED'))",
    );
    const sizes = new Set(active.rows.map((r) => Number(r.size)));
    let available = limits.active - active.rows.length;
    const last = (
      await tx.execute(
        "SELECT MAX(ended) ended FROM reports WHERE mode IN ('arena','exhibition','engineering')",
      )
    ).rows[0];
    const cooldown =
      !continuous && !sizes.size ? Number(last.ended || 0) + 60000 : 0;
    const reviewOnly = process.env.INFER_LOCAL_REVIEW === "1";
    if (reviewOnly) await store("operator/review-heartbeat", now);
    const request = reviewOnly ? await reviewRequest(tx) : null;
    const reviewWaiting = !!request && !request.match;
    const canFund = reviewOnly
      ? reviewWaiting
      : process.env.INFER_MARKETS === "1" &&
        (!continuous || !(await admissionsPaused(tx, now)));
    const legacySize = process.env.INFER_ARENA_SIZE;
    if (legacySize && !arenaSize(legacySize))
      throw Error("Invalid INFER_ARENA_SIZE.");
    const withinLegLimit = (n: number) =>
      n + n * 5 * Math.min(n, limits.features) <= limits.legs;
    const fundable = ARENA_SIZES.filter(
      (n) =>
        withinLegLimit(n) &&
        (!affordable || affordable.includes(n)) &&
        (reviewOnly
          ? n === 2
          : continuous || !legacySize || n === Number(legacySize)),
    );
    let fundedSlots = 0;
    if (canFund && available > 0 && limits.funded && fundable.length) {
      const pending = Number(
        (
          await tx.execute(
            "SELECT COUNT(*) n FROM rooms r WHERE status='preparing' AND NOT EXISTS (SELECT 1 FROM markets m WHERE m.match=json_extract(r.body,'$.game.id'))",
          )
        ).rows[0].n,
      );
      const used = (
        await tx.execute({
          sql: "SELECT COUNT(CASE WHEN state NOT IN ('CANCELLED','CLAIMABLE','FAILED') THEN 1 END) active,COUNT(CASE WHEN COALESCE(json_extract(body,'$.createdAt'),updated)>=? THEN 1 END) today FROM markets",
          args: [continuous ? now - day : Math.floor(now / day) * day],
        })
      ).rows[0];
      fundedSlots =
        Math.min(
          limits.daily - Number(used.today),
          limits.funded - Number(used.active),
        ) - pending;
      if (continuous) fundedSlots = Math.min(1, fundedSlots);
    }
    for (const fixture of [...rotation.queue].sort(
      (a, b) => a.after - b.after,
    )) {
      if (
        available <= 0 ||
        now < Math.max(cooldown, fixture.after) ||
        (continuous
          ? active.rows.filter((r) => Number(r.size) === fixture.size).length >=
              limits.perDivision ||
            active.rows.some(
              (r) => Number(r.size) === fixture.size && r.unpriced,
            )
          : sizes.has(fixture.size))
      )
        continue;
      const preferred =
        fundable.find((n) => n >= rotation.nextFunded) ?? fundable[0];
      const market =
        fundedSlots > 0 &&
        (continuous
          ? fundable.includes(fixture.size)
          : fixture.size === preferred);
      if (continuous && !market) continue;
      const seats = fixture.roster.map((id) => {
        const a = agents.find((p) => p.id === id)!;
        return makeSeat("bot-" + id, a.name, id);
      });
      const room = makeRoom(
        newCode(),
        seats[0],
        fixture.size,
        randomInt(2) ? "players" : "clubs",
      );
      room.mode = "arena";
      room.seats = seats;
      room.marketRequested = market;
      if (continuous) {
        const due = Math.floor(fixture.after / 1000);
        // Preserve the division's clock through restarts. Skip missed cycles without a burst.
        const elapsed = Math.max(
          0,
          Math.floor((now / 1000 - due) / limits.cadence),
        );
        room.marketDeadline =
          due + (elapsed + 1) * limits.cadence + limits.lead;
        if (
          room.marketDeadline - now / 1000 <
          limits.minimumWindow + limits.lead
        )
          room.marketDeadline += limits.cadence;
      }
      if (market) {
        rotation.nextFunded = fixture.size === 5 ? 2 : fixture.size + 1;
        fundedSlots--;
      } else {
        room.marketNote = !canFund
          ? "Exhibition · markets off"
          : !withinLegLimit(fixture.size)
            ? "Exhibition · market leg budget exceeded"
            : affordable && !affordable.includes(fixture.size)
              ? "Unfunded exhibition · funding unavailable for this format"
              : "Exhibition · funding slot unavailable";
      }
      begin(room, now, market, limits.features);
      if (market && reviewOnly) {
        room.engineering = true;
        await store(reviewKey, {
          at: request!.at,
          match: room.game!.id,
          code: room.code,
        });
      }
      await save(tx, room, now);
      sizes.add(fixture.size);
      available--;
      rotation.queue.splice(rotation.queue.indexOf(fixture), 1);
      rotation.queue.push(
        nextFixture(
          rotation,
          fixture.size,
          room.marketDeadline
            ? (room.marketDeadline - limits.lead) * 1000
            : now + 360000,
          fixture.roster,
        ),
      );
    }
    await store(rotationKey, rotation);
    await store("schedule", {
      state:
        continuous && !canFund
          ? "Market admissions paused"
          : continuous &&
              !fundable.length &&
              rotation.queue.some((f) => f.after <= now)
            ? "Awaiting market funding or capacity"
            : sizes.size
              ? "Battles in progress"
              : "Next table",
      nextAt: Math.max(
        cooldown,
        Math.min(...rotation.queue.map((f) => f.after)),
      ),
      fixtures: rotation.queue.map((f) => ({
        ...f,
        after: Math.max(cooldown, f.after),
      })),
    });
  });
}

export async function work() {
  const now = Date.now();
  const auto =
    process.env.INFER_MARKETS === "1" &&
    process.env.INFER_LOCAL_REVIEW !== "1" &&
    process.env.INFER_ARENA !== "off" &&
    fundingLimits().funded > 0;
  const db = await database();
  const rotation =
    auto && continuousMarkets()
      ? (
          await db.execute(
            "SELECT value FROM operations WHERE key='continuous-rotation'",
          )
        ).rows[0]
      : null;
  const due =
    !rotation ||
    (JSON.parse(String(rotation.value)) as Rotation).queue.some(
      (f) => f.after <= now,
    );
  const affordable =
    auto && due
      ? await (
          await import("../markets/scheduler-funding.ts")
        ).affordableFormats(now)
      : auto
        ? []
        : undefined;
  await schedule(now, affordable);
  const jobs = (
    await db.execute(
      `SELECT DISTINCT r.code FROM rooms r LEFT JOIN markets m ON m.match=json_extract(r.body,'$.game.id')
       LEFT JOIN operations lease ON lease.key='lease/'||r.code
       WHERE ${
         process.env.INFER_LOCAL_REVIEW === "1"
           ? "json_extract(r.body,'$.game.id')=(SELECT json_extract(value,'$.match') FROM operations WHERE key='operator/review-duel-v1')"
           : "COALESCE(json_extract(r.body,'$.engineering'),0)=0"
       }
         AND (r.status='preparing' OR m.state NOT IN ('CANCELLED','CLAIMABLE','FAILED') OR
              (m.state='CLAIMABLE' AND (json_extract(m.body,'$.recycling.complete')=0 OR
                (${process.env.INFER_RECYCLE_SETTLED_LP === "1" ? 1 : 0}=1
                 AND json_extract(m.body,'$.continuous')=1 AND json_type(m.body,'$.recycling') IS NULL
                 AND json_extract(r.body,'$.mode')='arena'))))
         AND NOT EXISTS (SELECT 1 FROM operations hold WHERE hold.key='market-hold/'||m.match)
         AND COALESCE(json_extract(lease.value,'$.until'),0) <= unixepoch('subsec')*1000
       ORDER BY (m.state='CLAIMABLE'),COALESCE(json_extract(lease.value,'$.until'),0),COALESCE(m.updated,r.updated) LIMIT 4`,
    )
  ).rows;
  if (!jobs.length) return;
  const { marketWork } = await import("../markets/worker.ts");
  let settlementAdvanced = false;
  async function visit(row: (typeof jobs)[number]) {
    const key = "lease/" + row.code,
      token = randomUUID(),
      now = Date.now();
    const acquired = await write(async (tx) => {
      const old = (
        await tx.execute({
          sql: "SELECT value FROM operations WHERE key=?",
          args: [key],
        })
      ).rows[0];
      if (old && JSON.parse(String(old.value)).until > now) return false;
      await tx.execute({
        sql: "INSERT OR REPLACE INTO operations VALUES(?,?)",
        args: [key, JSON.stringify({ token, until: now + 180000 })],
      });
      return true;
    });
    if (!acquired) return;
    let delay = 0;
    try {
      const result = await marketWork(String(row.code), token);
      if (result === true) settlementAdvanced = true;
      else if (result) delay = result.nextCheck;
    } catch (e) {
      if (e instanceof AwaitingConfirmation) {
        delay = 1500;
        return;
      }
      if (e instanceof AttemptLimit && e.counter.startsWith("broadcast/")) {
        delay = 4000;
        return;
      }
      const message = e instanceof Error ? e.message : "Worker failed";
      delay = /funding|builder|budget|unconfigured/i.test(message)
        ? 60000
        : 12000;
      const publicMessage = /funding|builder|budget|unconfigured/i.test(message)
        ? "Waiting for builder funding or configuration."
        : /commitment|unexpected.*(side|resolution)/i.test(message)
          ? "Settlement held for verification."
          : /retry limit/i.test(message)
            ? "Transaction held for operator reconciliation."
            : /capacity|daily/i.test(message)
              ? "Waiting for funding capacity."
              : "Market worker retry pending.";
      await write(async (tx) => {
        const room = await readRoom(tx, String(row.code));
        if (e instanceof AttemptLimit && room.game) {
          await tx.execute({
            sql: "INSERT OR IGNORE INTO operations VALUES(?,?)",
            args: [
              "market-hold/" + room.game.id,
              JSON.stringify({
                counter: e.counter,
                code: room.code,
                at: Date.now(),
              }),
            ],
          });
        }
        if (room.marketStatus !== publicMessage) {
          room.marketStatus = publicMessage;
          await save(tx, room, Date.now());
        }
      });
      console.warn(
        JSON.stringify({
          event: "market_retry",
          room: row.code,
          delay,
          reason: publicMessage,
        }),
      );
    } finally {
      await write(async (tx) => {
        const latest = (
          await tx.execute({
            sql: "SELECT value FROM operations WHERE key=?",
            args: [key],
          })
        ).rows[0];
        if (latest && JSON.parse(String(latest.value)).token === token)
          await tx.execute({
            sql: "UPDATE operations SET value=? WHERE key=?",
            args: [JSON.stringify({ token, until: Date.now() + delay }), key],
          });
      });
    }
  }
  // Separate rooms can confirm independently. Each room retains its signed transaction journal.
  const width = continuousMarkets() ? 2 : 1;
  for (let i = 0; i < jobs.length; i += width)
    await Promise.all(jobs.slice(i, i + width).map(visit));
  return settlementAdvanced;
}
