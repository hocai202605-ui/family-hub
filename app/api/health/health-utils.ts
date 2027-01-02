import { z } from "zod";
import { habitKey, initialHabits, kinds, lateSleep, sports, statuses } from "@/lib/health";

const member = z.enum(["CK", "VK", "BONG", "BA"]);
const date = z.iso.date().refine(value => value >= "1000-01-01");
const time = z.iso.time({ precision: -1 });
const habitName = z.string().trim().min(1).max(60).transform(name => {
  const normalized = name.normalize("NFC").replace(/\s+/g, " ");
  return initialHabits.find(h => habitKey(h) === habitKey(normalized)) ?? normalized;
});
const habitList = z.array(z.object({
  name: habitName,
  note: z.string().trim().max(500),
  bedtime: time.or(z.literal("")),
}).refine(h => !h.bedtime || h.name === lateSleep))
  .refine(items => new Set(items.map(h => habitKey(h.name))).size === items.length);
const dated = { member, date };
export const query = z.object({ member, month: z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/) });

export const write = z.discriminatedUnion("type", [
  z.object({
    ...dated, type: z.literal("activity"), sports: z.array(z.enum(sports)).max(6),
    habits: habitList.optional(),
    runTenths: z.number().int().min(0).max(9999),
  }).refine(v => (v.sports.length > 0 || !!v.habits?.length) && new Set(v.sports).size === v.sports.length && v.sports.includes("Chạy bộ") === (v.runTenths > 0)),
  z.object({ ...dated, type: z.literal("weight"), weight: z.number().positive().max(1000) }),
  z.object({ ...dated, type: z.literal("sleep"), sleepStart: time, sleepEnd: time }).refine(v => v.sleepStart !== v.sleepEnd),
  z.object({ member, type: z.literal("water"), delta: z.union([z.literal(1), z.literal(-1)]) }),
  z.object({
    member, type: z.literal("profile"), blood: z.string().trim().max(24),
    allergies: z.string().trim().max(500), notes: z.string().trim().max(1000),
  }),
  z.object({
    member, type: z.literal("targets"), runGoal: z.number().positive(), waterGoal: z.number().positive().nullable(),
    bedtime: time.or(z.literal("")), wakeTime: time.or(z.literal("")),
  }).refine(v => (!v.bedtime && !v.wakeTime) || (v.bedtime && v.wakeTime && v.bedtime !== v.wakeTime)),
  z.object({
    ...dated, type: z.literal("medical"), id: z.string().min(1).optional(),
    kind: z.enum(kinds), status: z.enum(statuses), title: z.string().trim().min(1).max(200),
    details: z.string().trim().max(2000),
  }),
]);

export const remove = z.discriminatedUnion("type", [
  z.object({ ...dated, type: z.literal("activity") }),
  z.object({ member, type: z.literal("medical"), id: z.string().min(1) }),
]);
