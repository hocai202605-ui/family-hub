import { prisma } from "@/lib/prisma";
import { dateFromInput } from "@/app/api/investments/investment-utils";
import { snapshotMonth, snapshotTotal } from "@/app/api/investments/snapshots/snapshot-utils";

export async function captureMonthlyAssetSnapshot(now = new Date()) {
  const month = snapshotMonth(now);
  // Never fill a missed month using today's prices or recreate past history.
  if (!month) return { status: "skipped", reason: "not-first-day" };

  return prisma.$transaction(async (tx) => {
    const existing = await tx.monthlyAssetSnapshot.findUnique({ where: { month } });
    if (existing) return { status: "exists", month };

    const investments = await tx.investment.findMany({
      where: { date: { lte: dateFromInput(`${month}-01`) } },
      select: { type: true, quantity: true, purchasePrice: true, currentPrice: true, interestRate: true, term: true },
    });
    // Unique month + skipDuplicates makes repeated/concurrent cron deliveries safe.
    const result = await tx.monthlyAssetSnapshot.createMany({
      data: [{ month, totalAssets: snapshotTotal(investments), investmentCount: investments.length, capturedAt: now }],
      skipDuplicates: true,
    });
    return { status: result.count ? "created" : "exists", month };
  });
}
