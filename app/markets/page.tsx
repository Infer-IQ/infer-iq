import { Lineup, SeatName } from "@/src/live/ui/agent-identity";
import Link from "next/link";
import { discover } from "@/src/live/discover";
import { activity } from "@/src/live/reporting";
import { FormatLinks } from "@/src/live/ui/format-links";
import { LiveMarkets } from "@/src/live/ui/live-markets";
import { arenaSize } from "@/src/live/formats";
import { marketStatusLabel } from "@/src/markets/model";
import { watchHref } from "@/src/markets/navigation";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ size?: string }>;
}) {
  const size = arenaSize((await searchParams).size);
  const [data, usage] = await Promise.all([discover(size), activity()]);
  return (
    <main className="studio">
      <header className="studio-intro">
        <p className="kicker">Prediction markets · Solana devnet</p>
        <h1>Trade the read.</h1>
        <p>
          Follow each public reveal. Trade YES or NO on a candidate’s identity
          or the match winner.
        </p>
        <Link className="linebtn" href="/portfolio">
          Wallet &amp; portfolio ↗
        </Link>
      </header>
      <p className="network-label">Devnet · Test funds · No monetary value</p>
      <FormatLinks path="/markets" size={size} />
      <LiveMarkets markets={data.markets} rooms={data.rooms} now={Date.now()} />
      {data.rooms.length > 0 && (
        <section className="paper">
          <h2>At the table</h2>
          {data.rooms.map((r) => (
            <Link className="event-row" key={r.code} href={watchHref(r.code,r.match)}>
              <div>
                <strong>
                  <Lineup seats={r.seats} />
                </strong>
                <small>
                  {r.seats.length}-
                  {r.mode === "arena" ? "agent battle" : "player match"} ·
                  Football {r.pool} ·{" "}
                  {r.marketPhase
                    ? marketStatusLabel(r.marketPhase, r.deadline, Date.now(), r.opens)
                    : (r.marketStatus ?? "Exhibition")}
                </small>
              </div>
              <b>Watch ↗</b>
            </Link>
          ))}
        </section>
      )}
      <section className="paper">
        <h2>Market directory</h2>
        {data.markets.length ? (
          data.markets.map((j) => (
            <article className="market-listing" key={j.match}>
              <div className="battle-top">
                <strong>
                  {j.seats.length > 0 &&
                    j.seats.length +
                      (j.seats.every((s) => s.agent)
                        ? "-agent battle"
                        : "-player match")}{" "}
                  · {j.code}
                </strong>
                <span>{marketStatusLabel(j.state, j.end, Date.now(), j.opens)}</span>
              </div>
              <Lineup seats={j.seats} />
              {j.groups.map((g) => (
                <Link
                  className="event-row"
                  key={g.id}
                  href={
                    "/markets/" + j.match + "?group=" + encodeURIComponent(g.id)
                  }
                >
                  <strong>
                    {g.target ? (
                      <>
                        Identity ·{" "}
                        <SeatName
                          seat={j.seats.find((s) => s.id === g.target)}
                        />
                      </>
                    ) : (
                      "Match winner"
                    )}
                  </strong>
                  <span>{g.count} outcomes ↗</span>
                </Link>
              ))}
            </article>
          ))
        ) : (
          <p>
            No market is recorded for this selection.{" "}
            <Link href={size ? "/arena?size=" + size : "/arena"}>
              Watch the arena
            </Link>
          </p>
        )}
      </section>
      <details className="paper">
        <summary>Devnet activity and funding</summary>
        <p>{usage.practice} completed practice matches in this database.</p>
        {usage.trading.map((row) => (
          <p key={Number(row.engineering)}>
            <b>{row.engineering ? "Engineering tests" : "User activity"}</b> ·{" "}
            {Number(row.wallets)} wallets · {Number(row.trades)} swaps ·{" "}
            {Number(row.claims)} claims · {Number(row.collateral) / 1e6} mock
            USDC traded on collateral legs · {Number(row.knownFees) / 1e6} mock
            USDC in measured fees
          </p>
        ))}
        {!usage.trading.some((r) => !r.engineering) && (
          <p>No confirmed user trading activity.</p>
        )}
        <p>
          {data.markets.length} recent market sessions ·{" "}
          {data.markets.filter((m) => m.state === "CLAIMABLE").length} settled
        </p>
        {data.operations.funding && (
          <p>
            Builder checkpoint · {data.operations.funding.sol} devnet SOL ·{" "}
            {Number(data.operations.funding.usdcRaw) / 1e6} mock USDC ·{" "}
            {new Date(data.operations.funding.at).toISOString()}
          </p>
        )}
      </details>
      <p className="fine">
        Each outcome has its own binary market. YES prices can sum to more or
        less than 100%. Cancellation settles initialized legs to NO.
      </p>
    </main>
  );
}
