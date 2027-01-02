import { NextRequest, NextResponse } from "next/server";
import { auditUsername } from "@/lib/audit";
import { requireAnyApiAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { yearRange } from "@/app/api/expenses/expense-utils";
import { allocate, DEFAULT_ANNUAL_BUDGET, jarOrder, presets, share } from "@/lib/expense-plan";
import { annualKeys, planSchema, ensureDefaultJars, FFA_JAR_ID, LTSS_JAR_ID, ffaValueForYear, ltssNetForYear, toJarResponse } from "./jar-utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAnyApiAccess(request, ["expenses.yearly", "expenses.monthly"]);
  if ("response" in auth) return auth.response;

  const year = request.nextUrl.searchParams.get("year");
  const range = year ? yearRange(year) : null;

  if (!range) {
    return NextResponse.json({ error: "Invalid or missing year query parameter." }, { status: 400 });
  }

  await ensureDefaultJars(auditUsername(auth.user));

  const keys = annualKeys(year!);
  const [jars, expenseCategories, spentGroups, ltssNet, ffaValue, plan] = await Promise.all([
    prisma.expenseJar.findMany({
      where: { id: { in: [...jarOrder] } },
      include: { categories: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.category.findMany({
      where: { type: "EXPENSE" },
      select: { id: true },
    }),
    prisma.expense.groupBy({
      by: ["category"],
      where: {
        date: {
          gte: range.start,
          lt: range.end,
        },
      },
      _sum: { amount: true },
    }),
    ltssNetForYear(range),
    ffaValueForYear(range),
    prisma.monthlyBudget.findMany({ where: { month: { in: keys } }, select: { month: true, amount: true } }),
  ]);

  const amounts = new Map(plan.map(row => [row.month, row.amount]));
  const budget = amounts.get(year!) ?? DEFAULT_ANNUAL_BUDGET;
  const defaults = allocate(budget, presets[0].weights);
  const spentByCategory = new Map(
    spentGroups.map((row) => [row.category, row._sum.amount ?? 0]),
  );
  const assigned = new Set(jars.flatMap((jar) => jar.categories.map((item) => item.categoryId)));

  return NextResponse.json({
    budget,
    jars: jarOrder.map((id, i) => {
      const jar = jars.find(item => item.id === id)!;
      const limitAmount = amounts.get(keys[i + 1]) ?? defaults[i];
      const fromCategories = jar.categories.reduce(
        (sum, item) => sum + (spentByCategory.get(item.categoryId) ?? 0),
        0,
      );
      const isLtss = jar.id === LTSS_JAR_ID;
      const isFfa = jar.id === FFA_JAR_ID;
      const investmentAmount = Math.max(0, isLtss ? ltssNet : isFfa ? ffaValue : 0);
      return {
        ...toJarResponse({
          ...jar,
          limitAmount,
          targetPercent: share(limitAmount, budget),
          spent: fromCategories + investmentAmount,
          spentSource: isLtss || isFfa ? "investments" : "expenses",
        }),
        investmentAmount,
      };
    }),
    unassignedCategoryIds: expenseCategories
      .map((category) => category.id)
      .filter((id) => !assigned.has(id)),
  });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAnyApiAccess(request, ["expenses.yearly", "expenses.monthly"]);
  if ("response" in auth) return auth.response;
  const parsed = planSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Phân bổ không hợp lệ." }, { status: 400 });
  const { year, budget, limits, edit } = parsed.data;
  const actor = auditUsername(auth.user);
  const categoryIds = [...new Set(edit?.categoryIds)];
  if (categoryIds.length) {
    const found = await prisma.category.count({ where: { type: "EXPENSE", id: { in: categoryIds } } });
    if (found !== categoryIds.length) {
      return NextResponse.json({ error: "Danh mục chi tiêu không còn tồn tại." }, { status: 400 });
    }
  }

  const amounts = [budget, ...limits];
  const writes = annualKeys(year).map((month, i) => prisma.monthlyBudget.upsert({
    where: { month },
    create: { month, amount: amounts[i], createdBy: actor, updatedBy: actor },
    update: { amount: amounts[i], updatedBy: actor },
  }));
  await prisma.$transaction([
    ...writes,
    ...(edit ? [
      prisma.expenseJar.update({ where: { id: edit.id }, data: { label: edit.label, updatedBy: actor } }),
      prisma.expenseJarCategory.deleteMany({
        where: { OR: [{ jarId: edit.id }, { categoryId: { in: categoryIds } }] },
      }),
      ...(categoryIds.length ? [prisma.expenseJarCategory.createMany({
        data: categoryIds.map(categoryId => ({ jarId: edit.id, categoryId })),
      })] : []),
    ] : []),
  ]);
  return NextResponse.json({ year, budget, limits });
}
