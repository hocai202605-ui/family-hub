import type { GrowthPlanItem } from "@prisma/client";
import { z } from "zod";
import { categories, type GrowthGoal } from "@/lib/growth-goals";

export const reportFilter = z.object({
  year: z.string().regex(/^\d{4}$/),
  member: z.enum(["CK", "VK"]),
});

export const goalId = z.object({ id: z.string().min(1).max(100) });
export const goalSchema = reportFilter.extend({
  member: z.enum(["CK", "VK", "GIA_DINH"]),
  quarter: z.number().int().min(1).max(4).nullable(),
  title: z.string().trim().min(1).max(180),
  note: z.string().trim().max(2000),
  category: z.enum(categories),
  progress: z.number().int().min(0).max(100),
  deadline: z.iso.date(),
}).refine(g => g.deadline.startsWith(g.year + "-") && (g.quarter === null ||
  (Math.ceil(Number(g.deadline.slice(5, 7)) / 3) === g.quarter && [0, 100].includes(g.progress))));

// Year and quarter records use the period's first month for indexing.
// Only these two scopes store structured details in the text column.
export function goalRecord({ year, quarter, member, ...details }: Omit<GrowthGoal, "id">) {
  const month = ((quarter ?? 1) - 1) * 3 + 1;
  return {
    scope: quarter ? "quarter" : "year",
    member,
    month: year + "-" + String(month).padStart(2, "0"),
    text: JSON.stringify(details),
    isCompleted: details.progress === 100,
  };
}

export function readGoal(row: GrowthPlanItem): GrowthGoal {
  const goal = goalSchema.parse({
    ...JSON.parse(row.text),
    year: row.month.slice(0, 4),
    quarter: row.scope === "quarter" ? Math.ceil(Number(row.month.slice(5)) / 3) : null,
    member: row.member,
  });
  return { id: row.id, ...goal };
}
