import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { toSnapshotHistory } from "./snapshot-utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireApiAccess(request, "investments");
  if ("response" in auth) return auth.response;
  try {
    const rows = await prisma.monthlyAssetSnapshot.findMany({ orderBy: { month: "asc" } });
    return NextResponse.json({ snapshots: toSnapshotHistory(rows) });
  } catch {
    return NextResponse.json({ error: "Không thể tải lịch sử tài sản. Vui lòng kiểm tra cấu hình cơ sở dữ liệu." }, { status: 500 });
  }
}
