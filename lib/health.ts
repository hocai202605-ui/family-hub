export const people = { CK: "CK · Quỳnh", VK: "VK · Vợ", BONG: "Bông · Bé gái", BA: "Bà · Nội" };
export type Person = keyof typeof people;
export const sports = ["Đi bộ", "Chạy bộ", "Gym", "Pickleball", "Cầu lông", "Đạp xe"] as const;
export type Sport = typeof sports[number];
export const colors: Record<Sport, string> = {
  "Đi bộ": "#14B8A6", "Chạy bộ": "#F97316", Gym: "#10B981",
  Pickleball: "#8B5CF6", "Cầu lông": "#0EA5E9", "Đạp xe": "#F43F5E",
};
export const kinds = ["Khám định kỳ", "Tiêm chủng", "Đơn thuốc"] as const;
export const statuses = ["Sắp tới", "Đã hoàn thành", "Định kỳ"] as const;
export type Medical = {
  id: string; date: string; kind: typeof kinds[number]; title: string; details: string; status: typeof statuses[number];
};
export const lateSleep = "Thức khuya / Mất ngủ";
export const initialHabits = ["Nhậu / Bia rượu", lateSleep, "Không ngủ trưa"];
export const habitKey = (name: string) => name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");
export type HabitEntry = { name: string; note: string; bedtime: string };

export type Day = {
  habits: HabitEntry[];
  date: string; sports: Sport[]; runTenths: number; waterQuarters: number;
  sleepStart: string | null; sleepEnd: string | null; weight: number | null;
};
export const emptyProfile = {
  customHabits: [] as string[], blood: "", allergies: "", notes: "", runGoal: 40, waterGoal: null as number | null, bedtime: "", wakeTime: "",
};
export type HealthData = {
  days: Day[]; records: Medical[]; profile: typeof emptyProfile;
  latest: { date: string; weight: number } | null;
};
export function shiftMonth(month: string, step: number) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + step);
  return date.toISOString().slice(0, 7);
}
export function sleepMinutes(start: string, end: string) {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return (minutes(end) - minutes(start) + 1440) % 1440;
}
export function summarize(days: Day[], month: string) {
  const rows = days.filter(d => d.date.startsWith(month));
  const entries = rows.filter(d => d.sports.length || d.habits?.length);
  const flagged = rows.filter(d => d.habits?.length);
  const habitCounts = new Map<string, number>();
  for (const day of flagged) {
    for (const habit of day.habits) habitCounts.set(habit.name, (habitCounts.get(habit.name) ?? 0) + 1);
  }
  const active = rows.filter(d => d.sports.length);
  const km = active.reduce((n, d) => n + (d.sports.includes("Chạy bộ") ? d.runTenths : 0), 0) / 10;
  const counts = sports.map(sport => ({ sport, count: active.filter(d => d.sports.includes(sport)).length }));
  const total = counts.reduce((n, row) => n + row.count, 0);
  const best = counts.reduce((a, b) => b.count > a.count ? b : a);
  const sleep = rows.flatMap(d => d.sleepStart && d.sleepEnd ? [sleepMinutes(d.sleepStart, d.sleepEnd)] : []);
  const average = sleep.length ? Math.round(sleep.reduce((a, b) => a + b, 0) / sleep.length) : 0;
  return { entries, flagged, habitCounts, active, total, best, counts, km, average };
}
