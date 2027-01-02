import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { auditUsername } from "@/lib/audit";
import { canAccessMenu, requireApiAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { dateFromInput, yearRange } from "../../expenses/expense-utils";
import { changeSchema, infoSchema, toTrip, writeInfo, yearSchema } from "./trip-utils";

export const dynamic = "force-dynamic";
const problem = (error: string, status = 400) => NextResponse.json({ error }, { status });
class TripError extends Error {}
function failure(e: unknown) {
  if (e instanceof TripError) return problem(e.message, 409);
  if (e instanceof Error && "code" in e && e.code === "P2021") return problem("Chưa khởi tạo bảng chuyến đi. Cần áp dụng migration family_trips.", 503);
  return problem("Không thể truy cập chuyến đi. Vui lòng thử lại.", 500);
}

async function playCategories(db: Prisma.TransactionClient) {
  const links = await db.expenseJarCategory.findMany({ where: { jarId: "PLAY" }, select: { categoryId: true } });
  return db.category.findMany({
    where: { type: "EXPENSE", id: { in: links.map(l => l.categoryId) } },
    select: { id: true, label: true }, orderBy: { label: "asc" },
  });
}

export async function GET(req: NextRequest) {
  const auth = await requireApiAccess(req, "travel.details");
  if ("response" in auth) return auth.response;
  const year = yearSchema.safeParse(req.nextUrl.searchParams.get("year"));
  if (!year.success) return problem("Năm không hợp lệ.");
  const range = yearRange(year.data)!;
  try {
    const [rows, categories] = await Promise.all([
      prisma.travelTrip.findMany({ where: { start: { gte: range.start, lt: range.end } }, orderBy: [{ start: "asc" }, { createdAt: "asc" }] }),
      canAccessMenu(auth.user, "expenses.monthly") ? playCategories(prisma) : null,
    ]);
    return NextResponse.json({ trips: rows.map(toTrip), categories }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) { return failure(e); }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiAccess(req, "travel.details");
  if ("response" in auth) return auth.response;
  const result = infoSchema.safeParse(await req.json().catch(() => null));
  if (!result.success) return problem("Kiểm tra tên, thời gian, ngân sách và thành viên.");
  const actor = auditUsername(auth.user);
  try {
    const row = await prisma.travelTrip.create({ data: {
      ...writeInfo(result.data), days: [[]],
      checklist: ["Giấy tờ tùy thân", "Quần áo", "Sạc điện thoại"].map(text => ({ text, done: false })),
      createdBy: actor, updatedBy: actor,
    } });
    return NextResponse.json(toTrip(row), { status: 201 });
  } catch (e) { return failure(e); }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAccess(req, "travel.details");
  if ("response" in auth) return auth.response;
  const result = changeSchema.safeParse(await req.json().catch(() => null));
  if (!result.success) return problem("Thông tin chuyến đi không hợp lệ.");
  const { id, revision, change } = result.data;
  if (change.type === "sync" && !canAccessMenu(auth.user, "expenses.monthly")) {
    return problem("Bạn cần quyền Chi tiêu tháng để đồng bộ.", 403);
  }
  const actor = auditUsername(auth.user);
  try {
    const trip = await prisma.$transaction(async tx => {
      // Claim this version before creating any expenses. A concurrent save must reload.
      const lock = await tx.travelTrip.updateMany({
        where: { id, revision }, data: { revision: { increment: 1 }, updatedBy: actor },
      });
      if (!lock.count) throw new TripError("Chuyến đi đã thay đổi. Hãy tải lại trước khi sửa tiếp.");
      let data: Prisma.TravelTripUpdateInput;
      switch (change.type) {
        case "info": data = writeInfo(change.info); break;
        case "days": data = { days: change.days }; break;
        case "journal": data = { journal: change.journal }; break;
        case "checklist": data = { checklist: change.checklist }; break;
        default: {
          const { costs, title } = toTrip(await tx.travelTrip.findUniqueOrThrow({ where: { id } }));
          if (change.type === "cost") costs.push(change.cost);
          else if (change.type === "removeCost") {
            if (!costs[change.index] || costs[change.index].expenseId) throw new TripError("Chỉ xóa được khoản chưa đồng bộ.");
            costs.splice(change.index, 1);
          } else {
            const allowed = await playCategories(tx);
            if (!allowed.some(c => c.id === change.category)) throw new TripError("Chọn danh mục chi thuộc lọ Hưởng thụ.");
            for (const cost of costs) {
              if (cost.expenseId) continue;
              const expense = await tx.expense.create({ data: {
                category: change.category, date: dateFromInput(cost.date), amount: cost.amount, member: "GIA_DINH",
                note: [title, cost.group, cost.title].join(" · "), createdBy: actor, updatedBy: actor,
              } });
              cost.expenseId = expense.id;
            }
          }
          data = { costs };
        }
      }
      return tx.travelTrip.update({ where: { id }, data });
    }, { timeout: 30000 });
    return NextResponse.json(toTrip(trip));
  } catch (e) { return failure(e); }
}
