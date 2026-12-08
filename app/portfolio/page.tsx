import { Portfolio } from "@/src/markets/ui/portfolio";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ address?: string }>;
}) {
  const { address } = await searchParams;
  return (
    <Portfolio
      localReview={process.env.INFER_LOCAL_REVIEW === "1"}
      key={address ?? "connected"}
      inspect={typeof address === "string" ? address : undefined}
    />
  );
}
