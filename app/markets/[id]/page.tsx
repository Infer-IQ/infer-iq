import { marketBook, priceHistory } from "@/src/markets/trading";
import { BookUI } from "@/src/markets/ui/book";
import { ProgressionReplay } from "@/src/markets/ui/progression-replay";
import { notFound } from "next/navigation";
import { RuleError } from "@/src/live/types";
import "../market-ticket.css";
import "../market-progression.css";
import "../price-history.css";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ group?: string; outcome?: string; replay?: string }>;
}) {
  const { id } = await params;
  try {
    const b = await marketBook(id, true);
    const { group, outcome, replay } = await searchParams;
    if (replay === "1") {
      const room = b.archive;
      if (
        process.env.INFER_LOCAL_REVIEW !== "1" ||
        b.job.phase !== "CLAIMABLE" ||
        !room?.match?.result ||
        !b.job.openedAt
      )
        notFound();
      return (
        <ProgressionReplay
          match={id}
          code={b.job.code}
          openedAt={b.job.openedAt}
          deadline={b.job.end}
          start={room.match.start}
          gameEnd={room.match.end}
          seats={room.seats}
          clues={room.match.history}
        />
      );
    }
    const selected =
      b.job.groups.find((g) => g.id === group) ?? b.job.groups[0];
    const leg =
      selected?.legs.find((l) => l.address === outcome) ?? selected?.legs[0];
    return (
      <BookUI
        initialHistory={
          leg ? await priceHistory(id, leg.address, 0) : undefined
        }
        key={id + "/" + group + "/" + outcome}
        initialGroup={group}
        initialOutcome={outcome}
        localReview={process.env.INFER_LOCAL_REVIEW === "1"}
        initial={JSON.parse(JSON.stringify(b))}
      />
    );
  } catch (e) {
    if (e instanceof RuleError && e.status === 404) notFound();
    throw e;
  }
}
