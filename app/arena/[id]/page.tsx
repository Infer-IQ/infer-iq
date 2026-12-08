import { Agent } from "@/src/live/ui/arena";
import { arenaSize } from "@/src/live/formats";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ size?: string }>;
}) {
  return <Agent id={(await params).id} size={arenaSize((await searchParams).size)} />;
}
