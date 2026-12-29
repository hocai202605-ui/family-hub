import { NextRequest, NextResponse } from "next/server";
import { auditUsername } from "@/lib/audit";
import { requireApiAccess } from "@/lib/auth";
import { PRIVATE_GOLD_DISCOUNT } from "@/lib/gold-pricing";
import { prisma } from "@/lib/prisma";
import { marketPriceUpdateSchema } from "../investment-utils";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  const auth = await requireApiAccess(request, "investments");
  if ("response" in auth) return auth.response;

  const parsed = marketPriceUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Giá thị trường không hợp lệ." }, { status: 400 });

  const { type } = parsed.data;
  const normalize = (name: string) => name.trim().toLocaleLowerCase("vi");
  const groups = "phuQuyPrice" in parsed.data
    ? [
        { names: ["phú quý", "vàng phú quý"], currentPrice: parsed.data.phuQuyPrice },
        { names: ["tư nhân", "vàng tư nhân", "mua vàng"], currentPrice: parsed.data.phuQuyPrice - PRIVATE_GOLD_DISCOUNT },
      ]
    : [{ names: [normalize(parsed.data.name)], currentPrice: parsed.data.currentPrice }];
  const result = await prisma.$transaction(async (tx) => {
    const items = await tx.investment.findMany({ where: { type }, select: { id: true, name: true } });
    const updates = [];
    for (const { names, currentPrice } of groups) {
      const ids = items.filter((item) => names.includes(normalize(item.name))).map((item) => item.id);
      if (!ids.length) continue;
      await tx.investment.updateMany({ where: { id: { in: ids }, type }, data: { currentPrice, updatedBy: auditUsername(auth.user) } });
      updates.push({ ids, currentPrice });
    }
    return updates;
  });
  if (!result.length) return NextResponse.json({ error: "Không tìm thấy nhóm tài sản." }, { status: 404 });
  return NextResponse.json("phuQuyPrice" in parsed.data ? { updates: result } : result[0]);
}
