import { z } from "zod";
import { PRIVATE_GOLD_DISCOUNT } from "@/lib/gold-pricing";

export const investmentFields = z.object({
  name: z.string().trim().min(1),
  type: z.enum([
    "GOLD",
    "STOCK",
    "SAVING",
    "REAL_ESTATE",
    "CRYPTO",
    "DEBT",
    "LOAN",
    "OTHER",
    "FUND_DCDS",
    "FUND_ETF_VN30",
    "DEBT_INTEREST",
    "OVERDRAFT_REPAY",
    "CAKE_BONUS",
    "COMMISSION",
  ]),
  quantity: z.number().positive(),
  purchasePrice: z.number().nonnegative(),
  currentPrice: z.number().nonnegative().optional(),
  interestRate: z.number().nullable().optional(),
  term: z.string().nullable().optional(),
  sourceType: z.enum(["saving", "overdraft"]).optional(),
  member: z.enum(["CK", "VK", "CON", "GIA_DINH"]),
  note: z.string().trim().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const investmentSchema = investmentFields.superRefine((data, ctx) => {
  if (data.type !== "GOLD") return;
  if (data.quantity === 0.5 || Number.isInteger(data.quantity)) return;
  ctx.addIssue({
    code: z.ZodIssueCode.custom,
    path: ["quantity"],
    message: "Gold quantity must be 0.5 or a positive integer.",
  });
});

export const marketPriceUpdateSchema = z.union([z.object({
  type: z.enum(["GOLD", "STOCK"]),
  name: z.string().trim().min(1),
  currentPrice: z.number().finite().positive(),
}), z.object({
  type: z.literal("GOLD"),
  phuQuyPrice: z.int().gt(PRIVATE_GOLD_DISCOUNT),
})]);

export function dateFromInput(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

export const TARGET_ASSET_TYPES = [
  "GOLD",
  "STOCK",
  "SAVING",
  "REAL_ESTATE",
  "CRYPTO",
  "OTHER",
  "FUND_DCDS",
  "FUND_ETF_VN30",
] as const;

export type TargetAssetType = (typeof TARGET_ASSET_TYPES)[number];
export type TargetUnit = "VND";

export const targetAssetTypeSchema = z.enum(TARGET_ASSET_TYPES);

export function targetUnitForType(type: TargetAssetType): TargetUnit {
  void type;
  return "VND";
}

export const upsertTargetsSchema = z.object({
  year: z.string().regex(/^\d{4}$/),
  items: z
    .array(
      z.object({
        type: targetAssetTypeSchema,
        targetValue: z.number().int().nonnegative(),
      }),
    )
    .min(1),
});

export function yearRange(year: string) {
  if (!/^\d{4}$/.test(year)) {
    return null;
  }

  const yearNumber = Number(year);
  const start = new Date(Date.UTC(yearNumber, 0, 1));
  const end = new Date(Date.UTC(yearNumber + 1, 0, 1));

  return { start, end };
}

export function formatInvestmentDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function toInvestmentResponse(investment: {
  sourceType: string;
  id: number;
  name: string;
  type: string;
  quantity: number;
  purchasePrice: number;
  currentPrice: number;
  interestRate: number | null;
  term: string | null;
  member: "CK" | "VK" | "CON" | "GIA_DINH";
  note: string | null;
  date: Date;
}) {
  return {
    id: investment.id,
    name: investment.name,
    type: investment.type,
    sourceType: investment.sourceType,
    quantity: investment.quantity,
    purchasePrice: investment.purchasePrice,
    currentPrice: investment.currentPrice,
    interestRate: investment.interestRate,
    term: investment.term,
    member: investment.member,
    note: investment.note || "",
    date: formatInvestmentDate(investment.date),
  };
}
