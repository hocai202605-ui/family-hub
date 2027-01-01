import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { vietnamToday } from "@/lib/vietnam-date";
import archive from "@/data/month-end-prices.json";
import { dateFromInput } from "../investment-utils";
import { loadCloses } from "./price-utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireApiAccess(request, "investments");
  if ("response" in auth) return auth.response;

  const today = vietnamToday();
  const items = await prisma.investment.findMany({
    where: {
      type: { in: ["GOLD", "STOCK", "FUND_DCDS", "FUND_ETF_VN30"] },
      date: { lt: dateFromInput(today.slice(0, 7) + "-01") },
    },
    select: { type: true, name: true, date: true },
    orderBy: { date: "asc" },
    distinct: ["type", "name"],
  });
  const prices = await loadCloses(items, today, archive);
  return NextResponse.json({ prices }, { headers: { "Cache-Control": "private, no-store" } });
}
