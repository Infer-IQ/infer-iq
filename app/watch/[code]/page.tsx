import { Watch } from "@/src/live/ui/watch";
import { marketSummary, publicReceipt } from "@/src/live/discover";
import { snapshot } from "@/src/live/service";
import { RuleError, type RoomView } from "@/src/live/types";
import { notFound } from "next/navigation";
import "../watch.css";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ match?: string; group?: string; outcome?: string }>;
}) {
  const code = (await params).code.toUpperCase(),
    { match, group, outcome } = await searchParams;
  let room: RoomView | null = null;
  if (match) {
    try {
      room = await publicReceipt(match);
    } catch (e) {
      if (!(e instanceof RuleError && e.status === 404)) throw e;
    }
    if (room && room.code !== code) notFound();
  }
  if (!room) {
    try {
      const view = await snapshot(code, null, true);
      if ("code" in view) room = view;
    } catch (e) {
      if (e instanceof RuleError && [403, 404].includes(e.status)) notFound();
      throw e;
    }
    if (match && room?.match?.id !== match) notFound();
  }
  const summary = room?.match ? await marketSummary(room.match.id) : null;
  return (
    <Watch
      key={code + "/" + room?.match?.id}
      code={code}
      expected={match ?? room?.match?.id}
      initialRoom={room}
      summary={summary}
      selection={{ group, outcome }}
    />
  );
}
