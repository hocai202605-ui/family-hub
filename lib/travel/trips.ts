export const statuses = ["Lên kế hoạch", "Sắp đi", "Đã hoàn thành"] as const;
export const members = ["CK", "VK", "Bông", "Bà"] as const;
export const groups = ["Di chuyển", "Khách sạn", "Ăn uống", "Vui chơi", "Khác"] as const;
export type Activity = { time: string; title: string; note: string; done: boolean };
export type PackItem = { text: string; done: boolean };
export type Cost = { group: typeof groups[number]; title: string; amount: number; date: string; expenseId?: number };
export type TripInfo = {
  title: string; start: string; end: string; status: typeof statuses[number]; budget: number; members: typeof members[number][];
};
export type Trip = TripInfo & {
  id: string; revision: number; days: Activity[][]; checklist: PackItem[]; costs: Cost[]; journal: string;
};
export type CategoryOption = { id: string; label: string };
export type Change =
  | { type: "info"; info: TripInfo }
  | { type: "days"; days: Activity[][] }
  | { type: "checklist"; checklist: PackItem[] }
  | { type: "journal"; journal: string }
  | { type: "cost"; cost: Cost }
  | { type: "removeCost"; index: number }
  | { type: "sync"; category: string };

export const money = (n: number) => n.toLocaleString("vi-VN") + " đ";
export const dateLabel = (d: string) => d.split("-").reverse().join("/");
export const dateSpan = (t: TripInfo) => (t.start.slice(0, 4) === t.end.slice(0, 4) ? dateLabel(t.start).slice(0, 5) : dateLabel(t.start)) + " – " + dateLabel(t.end);
export const spent = (t: Trip) => t.costs.reduce((sum, item) => sum + item.amount, 0);
export const percent = (n: number, total: number) => total ? Math.round(n / total * 100) : 0;
export function packing(t: Trip) {
  const count = t.checklist.filter(i => i.done).length;
  return { count, total: t.checklist.length, progress: percent(count, t.checklist.length) };
}
export function tripSummary(trips: Trip[], today: string) {
  const upcoming = trips.filter(t => t.status === "Sắp đi");
  const next = upcoming.filter(t => t.start >= today).sort((a,b) => a.start.localeCompare(b.start))[0];
  return {
    upcoming: upcoming.length, planning: trips.filter(t => t.status === "Lên kế hoạch").length,
    budget: trips.reduce((sum, t) => sum + t.budget, 0),
    actual: trips.reduce((sum, t) => sum + spent(t), 0),
    next, remainingDays: next ? (Date.parse(next.start) - Date.parse(today)) / 86400000 : null,
  };
}
