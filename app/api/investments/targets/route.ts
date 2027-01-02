import { NextRequest, NextResponse } from "next/server";
import { auditUsername } from "@/lib/audit";
import { requireAnyApiAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  TARGET_ASSET_TYPES,
  targetUnitForType,
  upsertTargetsSchema,
  yearRange,
} from "../investment-utils";

export const dynamic = "force-dynamic";

const ACCESS = ["investments.yearly", "investments"] as const;

export async function GET(request: NextRequest) {
  const auth = await requireAnyApiAccess(request, [...ACCESS]);
  if ("response" in auth) return auth.response;

  const year = request.nextUrl.searchParams.get("year");
  if (!yearRange(year ?? "")) {
    return NextResponse.json({ error: "Invalid or missing year (YYYY)." }, { status: 400 });
  }

  const rows = await prisma.investmentYearTarget.findMany({
    where: { year: year! },
  });
  const byType = new Map(rows.map((row) => [row.type, row.targetValue]));

  return NextResponse.json({
    year,
    targets: TARGET_ASSET_TYPES.map((type) => ({
      type,
      targetValue: byType.get(type) ?? 0,
      unit: targetUnitForType(type),
    })),
  });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAnyApiAccess(request, [...ACCESS]);
  if ("response" in auth) return auth.response;

  const parsed = upsertTargetsSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid target payload." }, { status: 400 });
  }

  const username = auditUsername(auth.user);
  const { year, items } = parsed.data;

  const savedOnly = request.nextUrl.searchParams.get("return") === "saved";
  const write = (item: (typeof items)[number]) =>
    prisma.investmentYearTarget.upsert({
      where: { year_type: { year, type: item.type } },
      create: { year, ...item, createdBy: username, updatedBy: username },
      update: { targetValue: item.targetValue, updatedBy: username },
      select: { type: true, targetValue: true },
    });

  try {
    // A single upsert already commits atomically. Return its result directly to the editor.
    const saved = items.length === 1 ? [await write(items[0])] : await prisma.$transaction(items.map(write));
    const rows = savedOnly ? saved : await prisma.investmentYearTarget.findMany({ where: { year } });
    return NextResponse.json({
      year,
      targets: rows.map(({ type, targetValue }) => ({ type, targetValue, unit: "VND" })),
    });
  } catch (error) {
    const code = error instanceof Error && "code" in error ? String(error.code) : "";
    console.error("Investment target save failed", /^P\d{4}$/.test(code) ? code : "unknown");
    if (["P1001", "P1002", "P1017", "P2024"].includes(code)) {
      return NextResponse.json({ error: "Kết nối dữ liệu bị gián đoạn. Vui lòng thử lưu lại." }, { status: 503 });
    }
    return NextResponse.json({ error: "Máy chủ chưa xác nhận được mục tiêu. Hãy tải lại để kiểm tra." }, { status: 500 });
  }
}
