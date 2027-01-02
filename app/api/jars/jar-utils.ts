import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DEFAULT_ANNUAL_BUDGET, MAX_BUDGET, jarOrder as JAR_IDS, type JarId } from "@/lib/expense-plan";
export { JAR_IDS, type JarId };

export const jarIdSchema = z.enum(JAR_IDS);

export const jarPatchSchema = z
  .object({
    label: z.string().trim().min(1).max(40).optional(),
    targetPercent: z.number().int().min(0).max(100).optional(),
    limitAmount: z.number().int().nonnegative().max(1_000_000_000_000).optional(),
    categoryIds: z.array(z.string().trim().min(1)).optional(),
  })
  .refine(
    (value) =>
      value.label !== undefined ||
      value.targetPercent !== undefined ||
      value.limitAmount !== undefined ||
      value.categoryIds !== undefined,
    {
      message: "Provide label, targetPercent, limitAmount and/or categoryIds.",
    },
  );

// Annual periods share the budget table, separate from monthly keys (YYYY-MM).
export function annualKeys(year: string) {
  return [year, ...JAR_IDS.map(id => year + ":" + id)];
}

export const planSchema = z.object({
  year: z.string().regex(/^\d{4}$/),
  budget: z.int().positive().max(MAX_BUDGET),
  limits: z.array(z.int().nonnegative()).length(JAR_IDS.length),
  edit: z.object({
    id: jarIdSchema,
    label: z.string().trim().min(1).max(40),
    categoryIds: z.array(z.string().min(1)),
  }).optional(),
}).refine(plan => plan.limits.every(limit => limit <= plan.budget));

export const DEFAULT_JARS: Array<{
  id: JarId;
  label: string;
  targetPercent: number;
  sortOrder: number;
  defaultCategoryIds: string[];
}> = [
  {
    id: "NEC",
    label: "Thiết yếu",
    targetPercent: 35,
    sortOrder: 1,
    defaultCategoryIds: ["Food", "Utilities", "Transport"],
  },
  {
    id: "FFA",
    label: "Tự do tài chính",
    targetPercent: 25,
    sortOrder: 2,
    defaultCategoryIds: [],
  },
  {
    id: "LTSS",
    label: "Tiết kiệm dài hạn",
    targetPercent: 25,
    sortOrder: 3,
    defaultCategoryIds: [],
  },
  {
    id: "PLAY",
    label: "Hưởng thụ",
    targetPercent: 5,
    sortOrder: 4,
    defaultCategoryIds: ["Shopping", "Entertainment"],
  },
  {
    id: "EDU",
    label: "Giáo dục và Sức khỏe",
    targetPercent: 5,
    sortOrder: 5,
    defaultCategoryIds: [],
  },
  {
    id: "GIVE",
    label: "Cho đi / Hiếu hỉ / MQH",
    targetPercent: 5,
    sortOrder: 6,
    defaultCategoryIds: [],
  },
];

export function defaultLimitForPercent(targetPercent: number) {
  return Math.round((DEFAULT_ANNUAL_BUDGET * targetPercent) / 100);
}

export async function ensureDefaultJars(actor: string) {
  const existing = await prisma.expenseJar.count({ where: { id: { in: [...JAR_IDS] } } });
  if (existing === JAR_IDS.length) return;
  await prisma.expenseJar.createMany({
    data: DEFAULT_JARS.map(({ id, label, targetPercent, sortOrder }) => ({
      id, label, targetPercent, sortOrder, limitAmount: defaultLimitForPercent(targetPercent),
      createdBy: actor, updatedBy: actor,
    })),
    skipDuplicates: true,
  });
  if (existing) return;
  const expenseCategories = await prisma.category.findMany({
    where: { type: "EXPENSE" },
    select: { id: true },
  });
  const existingIds = new Set(expenseCategories.map((category) => category.id));

  for (const jar of DEFAULT_JARS) {
    const ids = jar.defaultCategoryIds.filter((id) => existingIds.has(id));
    if (ids.length === 0) {
      continue;
    }

    await prisma.expenseJarCategory.createMany({
      data: ids.map((categoryId) => ({ jarId: jar.id, categoryId })),
      skipDuplicates: true,
    });
  }
}

export const LTSS_JAR_ID: JarId = "LTSS";
export const FFA_JAR_ID: JarId = "FFA";

export const INVESTMENT_JAR_COPY: Record<
  string,
  { hint: string; dialog: string; note: string }
> = {
  LTSS: {
    hint: "Sổ tiết kiệm − nợ",
    dialog: "Đổi tên và hạn mức. Số thực tế lấy từ sổ tiết kiệm trừ nợ và trả lãi vay trong năm đang xem.",
    note: "Số đã dùng = tiền gửi sổ tiết kiệm − (nợ + trả nợ lãi vay) theo năm báo cáo. Cộng thêm chi tiêu thuộc các danh mục được gán.",
  },
  FFA: {
    hint: "Vàng + CCQ",
    dialog: "Đổi tên và hạn mức. Số thực tế lấy từ đầu tư vàng và chứng chỉ quỹ trong năm đang xem.",
    note: "Số đã dùng = giá trị vàng + chứng chỉ quỹ (DCDS, ETF VN30) theo năm báo cáo. Cộng thêm chi tiêu thuộc các danh mục được gán.",
  },
};

function investmentPrincipal(item: { quantity: number; purchasePrice: number }) {
  return item.purchasePrice * item.quantity;
}

function debtOutstanding(item: { quantity: number; purchasePrice: number; currentPrice: number }) {
  const unit = item.currentPrice > 0 ? item.currentPrice : item.purchasePrice;
  return unit * item.quantity;
}

/** SAVING deposits minus DEBT and DEBT_INTEREST in the given year. */
export async function ltssNetForYear(range: { start: Date; end: Date }) {
  const rows = await prisma.investment.findMany({
    where: {
      type: { in: ["SAVING", "DEBT", "DEBT_INTEREST"] },
      NOT: { type: "SAVING", sourceType: "overdraft" },
      date: { gte: range.start, lt: range.end },
    },
    select: {
      type: true,
      quantity: true,
      purchasePrice: true,
      currentPrice: true,
    },
  });

  let saving = 0;
  let debt = 0;
  let debtInterest = 0;

  for (const row of rows) {
    if (row.type === "SAVING") {
      saving += investmentPrincipal(row);
    } else if (row.type === "DEBT") {
      debt += debtOutstanding(row);
    } else if (row.type === "DEBT_INTEREST") {
      debtInterest += investmentPrincipal(row);
    }
  }

  return Math.round(saving - debt - debtInterest);
}

function marketValue(item: { quantity: number; purchasePrice: number; currentPrice: number }) {
  const unit = item.currentPrice > 0 ? item.currentPrice : item.purchasePrice;
  return unit * item.quantity;
}

/** GOLD + fund certificates (DCDS, ETF VN30) recorded in the given year. */
export async function ffaValueForYear(range: { start: Date; end: Date }) {
  const rows = await prisma.investment.findMany({
    where: {
      type: { in: ["GOLD", "FUND_DCDS", "FUND_ETF_VN30"] },
      date: { gte: range.start, lt: range.end },
    },
    select: {
      quantity: true,
      purchasePrice: true,
      currentPrice: true,
    },
  });

  const total = rows.reduce((sum, row) => sum + marketValue(row), 0);
  return Math.round(total);
}

export function toJarResponse(jar: {
  id: string;
  label: string;
  targetPercent: number;
  limitAmount: number;
  sortOrder: number;
  categories: Array<{ categoryId: string }>;
  spent: number;
  spentSource?: "expenses" | "investments";
  syncHint?: string;
  syncDialog?: string;
  syncNote?: string;
}) {
  const copy = INVESTMENT_JAR_COPY[jar.id];
  return {
    id: jar.id,
    label: jar.label,
    targetPercent: jar.targetPercent,
    limitAmount: jar.limitAmount,
    sortOrder: jar.sortOrder,
    categoryIds: jar.categories.map((item) => item.categoryId),
    spent: jar.spent,
    spentSource: jar.spentSource ?? "expenses",
    syncHint: jar.syncHint ?? copy?.hint,
    syncDialog: jar.syncDialog ?? copy?.dialog,
    syncNote: jar.syncNote ?? copy?.note,
  };
}
