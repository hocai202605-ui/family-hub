import { assetPresentValue, type ValuedInvestment } from "@/lib/investment-value";
import { vietnamToday } from "@/lib/vietnam-date";

export function snapshotMonth(now: Date): string | null {
  const today = vietnamToday(now);
  return today.endsWith("-01") ? today.slice(0, 7) : null;
}

export function snapshotTotal(investments: ValuedInvestment[]): bigint {
  const total = Math.round(investments.reduce((sum, item) => sum + assetPresentValue(item), 0));
  if (!Number.isSafeInteger(total)) throw new Error("Invalid asset total.");
  return BigInt(total);
}

export function toSnapshotHistory(rows: {
  month: string;
  totalAssets: bigint;
  investmentCount: number;
  capturedAt: Date;
}[]) {
  return rows.map((row, index) => {
    const previous = index > 0 ? rows[index - 1] : null;
    const change = previous ? Number(row.totalAssets - previous.totalAssets) : null;
    return {
      month: row.month,
      totalAssets: Number(row.totalAssets),
      investmentCount: row.investmentCount,
      capturedAt: row.capturedAt.toISOString(),
      previousMonth: previous?.month ?? null,
      change,
      changePercent: previous && previous.totalAssets !== BigInt(0) && change !== null
        ? change / Math.abs(Number(previous.totalAssets)) * 100
        : null,
    };
  });
}

export function previousMonthStart(date: string): string {
  const [year, month] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10);
}

export function assetHistoryPoints(
  snapshots: ReturnType<typeof toSnapshotHistory>,
  today: string,
  currentTotal: number | null,
) {
  const baselineDate = previousMonthStart(today);
  const points = snapshots.map((snapshot) => ({
    id: snapshot.month,
    date: `${snapshot.month}-01`,
    totalAssets: snapshot.totalAssets,
    capturedAt: snapshot.capturedAt as string | null,
    comparisonDate: snapshot.previousMonth ? `${snapshot.previousMonth}-01` : null,
    change: snapshot.change,
    changePercent: snapshot.changePercent,
  }));

  if (currentTotal !== null && Number.isFinite(currentTotal)) {
    const totalAssets = Math.round(currentTotal);
    const baseline = snapshots.find((snapshot) => `${snapshot.month}-01` === baselineDate);
    const change = baseline ? totalAssets - baseline.totalAssets : null;
    points.push({
      id: "today",
      date: today,
      totalAssets,
      capturedAt: null,
      comparisonDate: baseline ? baselineDate : null,
      change,
      changePercent: baseline && baseline.totalAssets !== 0 && change !== null
        ? change / Math.abs(baseline.totalAssets) * 100
        : null,
    });
  }

  return { points, baselineDate };
}
