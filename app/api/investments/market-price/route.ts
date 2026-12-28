import { NextRequest, NextResponse } from "next/server";
import { auditUsername } from "@/lib/audit";
import { requireApiAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { marketPriceUpdateSchema } from "../investment-utils";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  const auth = await requireApiAccess(request, "investments");
  if ("response" in auth) return auth.response;

  const parsed = marketPriceUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Giá thị trường không hợp lệ." }, { status: 400 });

  const { type, name, currentPrice } = parsed.data;
  const result = await prisma.$transaction(async (tx) => {
    const items = await tx.investment.findMany({ where: { type }, select: { id: true, name: true } });
    const key = name.trim().toLocaleLowerCase("vi");
    const ids = items.filter((item) => item.name.trim().toLocaleLowerCase("vi") === key).map((item) => item.id);
    if (!ids.length) return null;
    await tx.investment.updateMany({ where: { id: { in: ids }, type }, data: { currentPrice, updatedBy: auditUsername(auth.user) } });
    return ids;
  });
  if (!result) return NextResponse.json({ error: "Không tìm thấy nhóm tài sản." }, { status: 404 });
  return NextResponse.json({ ids: result, currentPrice });
}
