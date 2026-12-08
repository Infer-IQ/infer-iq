import { notFound } from "next/navigation";
import { performanceSummary } from "@/src/live/performance";
import { Form } from "@/src/live/ui/form";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const stats = await performanceSummary(id, "practice", true);
  if (!stats.games) notFound();
  return (
    <main className="studio">
      <header className="studio-intro">
        <p className="kicker">Public practice profile</p>
        <h1>{stats.recent[0].name}</h1>
        <p>Recorded appearances in public practice markets.</p>
      </header>
      <Form stats={stats} label="Practice market form" />
    </main>
  );
}
