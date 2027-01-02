import { z } from "zod";
import type { TravelTrip } from "@prisma/client";
import { groups, members, statuses } from "@/lib/travel/trips";
import { dateFromInput, formatExpenseDate } from "../../expenses/expense-utils";

const text = z.string().trim().min(1).max(200);
const date = z.iso.date().refine(v => v >= "1000-01-01");
export const yearSchema = z.string().regex(/^[1-9]\d{3}$/);
export const infoSchema = z.object({
  title: text, start: date, end: date, status: z.enum(statuses),
  budget: z.int().nonnegative().max(1_000_000_000_000),
  members: z.array(z.enum(members)).min(1).max(4).refine(a => new Set(a).size === a.length),
}).refine(v => v.end >= v.start);
const activity = z.object({
  time: z.iso.time({ precision: -1 }), title: text, note: z.string().trim().max(1000), done: z.boolean(),
});
const cost = z.object({ group: z.enum(groups), title: text, amount: z.int().positive().max(2147483647), date });
const storedCost = cost.extend({ expenseId: z.int().positive().optional() });
const days = z.array(z.array(activity));
const checklist = z.array(z.object({ text, done: z.boolean() }));
export const changeSchema = z.object({
  id: z.string().min(1), revision: z.int().nonnegative(),
  change: z.discriminatedUnion("type", [
    z.object({ type: z.literal("info"), info: infoSchema }),
    z.object({ type: z.literal("days"), days }),
    z.object({ type: z.literal("checklist"), checklist }),
    z.object({ type: z.literal("journal"), journal: z.string().max(50000) }),
    z.object({ type: z.literal("cost"), cost }),
    z.object({ type: z.literal("removeCost"), index: z.int().nonnegative() }),
    z.object({ type: z.literal("sync"), category: text }),
  ]),
});
export function writeInfo(info: z.infer<typeof infoSchema>) {
  return { ...info, start: dateFromInput(info.start), end: dateFromInput(info.end), budget: BigInt(info.budget) };
}
export function toTrip(row: TravelTrip) {
  return {
    id: row.id, title: row.title, start: formatExpenseDate(row.start), end: formatExpenseDate(row.end),
    budget: Number(row.budget), status: row.status, members: row.members, revision: row.revision,
    days: days.parse(row.days), checklist: checklist.parse(row.checklist),
    costs: z.array(storedCost).parse(row.costs), journal: row.journal,
  };
}
