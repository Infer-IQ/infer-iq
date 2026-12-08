type Redeemable = { address: string; match: string; claimable: string };

export function redemptionReady(
  phase: string,
  account: { resolved: boolean; winningSide: number } | null,
) {
  return (
    (phase === "CLAIMABLE" || phase === "CANCELLED") &&
    account?.resolved === true &&
    (account.winningSide === 1 || account.winningSide === 2)
  );
}

export async function claimOutstanding(
  positions: Redeemable[],
  address: string | undefined,
  redeem: (position: Redeemable) => Promise<string | null>,
  confirmed: (address: string, signature: string) => void,
) {
  let count = 0;
  for (const position of positions) {
    if (position.claimable === "0" || (address && position.address !== address))
      continue;
    const signature = await redeem(position);
    if (!signature)
      throw new Error("Review the pending transaction before continuing.");
    confirmed(position.address, signature);
    count++;
  }
  return count;
}
