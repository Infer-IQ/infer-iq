import { database } from "./db.ts";
export async function activity() {
  const db = await database();
  const grouped = await db.execute(
    "SELECT engineering,COUNT(DISTINCT owner) wallets,SUM(direction<>'claim') trades,SUM(direction='claim') claims,SUM(CASE WHEN direction IN ('usdcToYes','usdcToNo') THEN CAST(units AS INTEGER) WHEN direction IN ('yesToUsdc','noToUsdc') THEN CAST(output AS INTEGER) ELSE 0 END) collateral,SUM(CAST(fee AS INTEGER)) knownFees,SUM(direction<>'claim' AND fee IS NULL AND direction NOT IN ('yesToNo','noToYes')) missingFees FROM trade_receipts GROUP BY engineering",
  );
  const rooms = await db.execute(
    "SELECT COUNT(*) matches FROM reports WHERE mode='practice'",
  );
  return { trading: grouped.rows, practice: Number(rooms.rows[0].matches) };
}
