import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { database, write } from "../src/live/db.ts";
import { commitmentBody, digest } from "../src/live/engine.ts";
const file = "docs/review/market-archive.json";
const duelFile = "docs/review/duel-6D3E194BE2-archive.json";
const settlement = JSON.parse(
  await readFile("docs/review/duel-6D3E194BE2-settlement.json", "utf8"),
);
const db = await database();
const query = async (sql, id) => (await db.execute({ sql, args: [id] })).rows;
function checkDuel(job) {
  assert.equal(job.code, settlement.fixture);
  assert.equal(job.match, settlement.match);
  assert.equal(job.phase, settlement.state);
  assert.deepEqual(
    job.groups.map((g) => g.address),
    settlement.groups.map((g) => g.address),
  );
  assert.deepEqual(
    job.groups.map((g) => g.legs.length),
    settlement.groups.map((g) => g.settledLegs),
  );
  assert.deepEqual(
    job.sigs,
    Object.fromEntries(
      settlement.receipts.map((r) => [r.operation, r.signature]),
    ),
  );
}
try {
  if (process.argv.includes("--restore")) {
    const duel = JSON.parse(await readFile(duelFile, "utf8"));
    assert.equal(duel.length, 1);
    checkDuel(duel[0].job);
    const archive = [...JSON.parse(await readFile(file, "utf8")), ...duel];
    for (const { room, job, trades, observations, ended } of archive) {
      const m = room.match,
        r = m.result;
      assert.ok(
        room.engineering &&
          r &&
          !m.own &&
          job.phase === "CLAIMABLE" &&
          m.id === job.match,
      );
      assert.equal(
        digest(
          commitmentBody(
            m.id,
            digest(m.cards),
            room.seats.map((s) => s.id),
            r.assignments,
            r.order,
            r.mapping,
            r.salt,
          ),
        ),
        job.commitment,
      );
      await write(async (tx) => {
        const existing = (
          await tx.execute({
            sql: "SELECT body FROM markets WHERE match=?",
            args: [m.id],
          })
        ).rows[0];
        if (existing) {
          const stored = JSON.parse(existing.body);
          assert.equal(
            stored.phase,
            job.phase,
            "Market is still in progress or has a different terminal state.",
          );
          assert.equal(
            stored.commitment,
            job.commitment,
            "Market commitment differs from the archive.",
          );
          assert.deepEqual(
            stored.groups,
            job.groups,
            "Market addresses or outcome mappings differ.",
          );
          if (job.match === settlement.match) checkDuel(stored);
        }
        const priorReport = (
          await tx.execute({
            sql: "SELECT public FROM reports WHERE id=?",
            args: [m.id],
          })
        ).rows[0];
        if (priorReport) {
          const prior = JSON.parse(priorReport.public);
          assert.equal(
            prior.match?.commitment,
            job.commitment,
            "Existing match receipt differs from the archive.",
          );
        }
        if (!existing)
          await tx.execute({
            sql: "INSERT INTO markets VALUES(?,?,?,?,?)",
            args: [m.id, job.code, job.phase, JSON.stringify(job), ended],
          });
        await tx.execute({
          sql: "INSERT OR IGNORE INTO reports VALUES(?,?,?,?,?)",
          args: [m.id, job.code, "engineering", ended, JSON.stringify(room)],
        });
        const samples = new Map(
          (
            await tx.execute({
              sql: "SELECT market,at,price,liquidity FROM observations WHERE match=?",
              args: [m.id],
            })
          ).rows.map((o) => [o.market + "/" + o.at, [o.price, o.liquidity]]),
        );
        const receipts = new Map(
          (
            await tx.execute({
              sql: "SELECT signature,market,owner,direction,units,output,fee,at FROM trade_receipts WHERE match=?",
              args: [m.id],
            })
          ).rows.map((t) => [t.signature, t]),
        );
        const missing = [];
        for (const [market, at, price, liquidity] of observations) {
          const prior = samples.get(market + "/" + at);
          if (prior)
            assert.deepEqual(
              prior,
              [price, liquidity],
              "Archived price observation differs.",
            );
          else
            missing.push({
              sql: "INSERT INTO observations VALUES(?,?,?,?,?)",
              args: [m.id, market, at, price, liquidity],
            });
        }
        for (const t of trades) {
          if (receipts.has(t.signature)) {
            assert.deepEqual(
              { ...receipts.get(t.signature) },
              t,
              "Archived trade receipt differs.",
            );
          } else
            missing.push({
              sql: "INSERT INTO trade_receipts VALUES(?,?,?,?,?,?,?,?,?,?)",
              args: [
                t.signature,
                m.id,
                t.market,
                t.owner,
                t.direction,
                t.units,
                t.output,
                t.fee,
                t.at,
                1,
              ],
            });
        }
        if (missing.length) await tx.batch(missing);
      });
      console.log("Review archive available", m.id);
    }
  } else if (
    process.argv.includes("--export") ||
    process.argv.includes("--export-duel")
  ) {
    const duel = process.argv.includes("--export-duel");
    const archive = [];
    const proofs = duel
      ? [settlement]
      : await Promise.all(
          ["winner", "identity"].map(async (kind) =>
            JSON.parse(
              await readFile("docs/review/devnet-" + kind + ".json", "utf8"),
            ),
          ),
        );
    for (const proof of proofs) {
      const report = (
        await query("SELECT public,ended FROM reports WHERE id=?", proof.match)
      )[0];
      const job = JSON.parse(
        (await query("SELECT body FROM markets WHERE match=?", proof.match))[0]
          .body,
      );
      const room = JSON.parse(report.public);
      assert.ok(
        room.engineering &&
          !room.match.own &&
          room.match.result &&
          job.phase === "CLAIMABLE" &&
          job.commitment === room.match.commitment,
      );
      if (duel) checkDuel(job);
      else assert.equal(job.commitment, proof.commitment);
      const trades = await query(
        "SELECT signature,market,owner,direction,units,output,fee,at FROM trade_receipts WHERE match=? ORDER BY at",
        proof.match,
      );
      const observations = (
        await query(
          "SELECT market,at,price,liquidity FROM observations WHERE match=? ORDER BY at,market",
          proof.match,
        )
      ).map((r) => [r.market, r.at, r.price, r.liquidity]);
      archive.push({ room, job, ended: report.ended, trades, observations });
    }
    await writeFile(duel ? duelFile : file, JSON.stringify(archive) + "\n");
    console.log(
      "Exported public settled records for",
      archive.map((a) => a.job.match).join(", "),
    );
  } else
    throw Error(
      "Use --restore to open the funded demo archive locally, or --export to package completed engineering receipts.",
    );
} finally {
  db.close();
}
