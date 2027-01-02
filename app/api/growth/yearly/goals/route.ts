import { NextRequest, NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/auth";
import { auditUsername } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { goalId, goalRecord, goalSchema, readGoal, reportFilter } from "./goal-utils";

export const dynamic = "force-dynamic";
const scope = { in: ["year", "quarter"] };
const invalid = () => NextResponse.json({ error: "Kiểm tra lại thông tin mục tiêu và thời hạn." }, { status: 400 });
const missing = () => NextResponse.json({ error: "Không tìm thấy mục tiêu." }, { status: 404 });

export async function GET(request: NextRequest) {
  const auth = await requireApiAccess(request, "calendar.yearly");
  if ("response" in auth) return auth.response;
  const filter = reportFilter.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!filter.success) return invalid();
  const { member, year } = filter.data;
  const rows = await prisma.growthPlanItem.findMany({
    where: { scope, member: { in: [member, "GIA_DINH"] }, month: { gte: year + "-01", lte: year + "-12" } },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json(rows.map(readGoal));
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAccess(request, "calendar.yearly");
  if ("response" in auth) return auth.response;
  const parsed = goalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalid();
  const username = auditUsername(auth.user);
  const row = await prisma.growthPlanItem.create({
    data: { ...goalRecord(parsed.data), createdBy: username, updatedBy: username },
  });
  return NextResponse.json(readGoal(row), { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiAccess(request, "calendar.yearly");
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => null);
  const key = goalId.safeParse(body);
  const parsed = goalSchema.safeParse(body);
  if (!key.success || !parsed.success) return invalid();
  const result = await prisma.growthPlanItem.updateMany({
    where: { id: key.data.id, scope },
    data: { ...goalRecord(parsed.data), updatedBy: auditUsername(auth.user) },
  });
  return result.count ? NextResponse.json({ ...key.data, ...parsed.data }) : missing();
}

export async function DELETE(request: NextRequest) {
  const auth = await requireApiAccess(request, "calendar.yearly");
  if ("response" in auth) return auth.response;
  const key = goalId.safeParse(await request.json().catch(() => null));
  if (!key.success) return invalid();
  const result = await prisma.growthPlanItem.deleteMany({ where: { id: key.data.id, scope } });
  return result.count ? NextResponse.json(key.data) : missing();
}
