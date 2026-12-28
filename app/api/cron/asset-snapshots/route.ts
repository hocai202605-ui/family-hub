import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/auth";
import { captureMonthlyAssetSnapshot } from "@/lib/asset-snapshots";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requireApiAccess(request, "investments", { cronOnly: true });
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await captureMonthlyAssetSnapshot());
  } catch {
    console.error("Monthly asset snapshot failed.");
    return NextResponse.json({ error: "Không thể chốt tài sản tháng." }, { status: 500 });
  }
}
