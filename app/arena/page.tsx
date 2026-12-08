import { Arena } from "@/src/live/ui/arena";
import { arenaSize } from "@/src/live/formats";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ size?: string; art?: string }>;
}) {
  const query = await searchParams;
  const reviewArt =
    process.env.INFER_ART_REVIEW === "1" &&
    (query.art === "proposal" || query.art === "current")
      ? query.art === "proposal"
      : undefined;
  return <Arena size={arenaSize(query.size)} proposed={reviewArt} />;
}
