export const DEFAULT_ANNUAL_BUDGET = 800_000_000;
export const MAX_BUDGET = 2_147_483_647;
export const jarOrder = ["NEC", "FFA", "LTSS", "PLAY", "EDU", "GIVE"] as const;
export type JarId = typeof jarOrder[number];
export const presets = [
  { label: "Khuyến nghị", weights: [35, 25, 25, 5, 5, 5] },
  { label: "6 lọ chuẩn", weights: [55, 10, 10, 10, 10, 5] },
  { label: "Tập trung đầu tư", weights: [30, 35, 20, 5, 5, 5] },
];
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
export const money = (value: number) => Math.round(value).toLocaleString("vi-VN") + " đ";
export const share = (amount: number, budget: number) => budget ? Math.round(amount / budget * 10000) / 100 : 0;

// Largest remainders keep a balanced allocation exact down to the last đồng.
export function allocate(budget: number, weights: number[]) {
  const total = sum(weights);
  if (!total) return allocate(budget, presets[0].weights);
  const raw = weights.map(weight => weight / total * budget);
  const amounts = raw.map(Math.floor);
  const order = raw.map((value, i) => ({ i, fraction: value - amounts[i] }))
    .sort((a, b) => b.fraction - a.fraction);
  const remainder = budget - sum(amounts);
  for (const { i } of order.slice(0, remainder)) amounts[i]++;
  return amounts;
}

export function resizePlan(limits: number[], before: number, after: number) {
  if (sum(limits) === before) return allocate(after, limits);
  return limits.map(value => Math.round(value / before * after));
}

export function expenseSummary(expenses: { date: string; amount: number }[]) {
  const monthlyData = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, amount: 0 }));
  for (const row of expenses) monthlyData[Number(row.date.slice(5, 7)) - 1].amount += row.amount;
  const totalExpense = sum(monthlyData.map(row => row.amount));
  const activeMonths = monthlyData.filter(row => row.amount > 0).length;
  return { monthlyData, totalExpense, activeMonths, averageExpense: activeMonths ? totalExpense / activeMonths : 0 };
}
