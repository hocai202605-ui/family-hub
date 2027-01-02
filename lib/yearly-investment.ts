import { assetInvestmentCost, savingCashFlow, type ValuedInvestment } from "./investment-value";

export const assets = {
  SAVING: { label: "Tiền tiết kiệm", color: "#10B981" },
  GOLD: { label: "Vàng", color: "#F59E0B" },
  FUND_DCDS: { label: "CCQ CP DCDS", color: "#6366F1" },
  FUND_ETF_VN30: { label: "CCQ ETF VN30", color: "#14B8A6" },
  STOCK: { label: "Chứng khoán", color: "#3B82F6" },
  CRYPTO: { label: "Crypto", color: "#A855F7" },
  REAL_ESTATE: { label: "BĐS", color: "#F97316" },
  OTHER: { label: "Khác", color: "#64748B" },
};

export type AssetKey = keyof typeof assets;
export const assetKeys = Object.keys(assets) as AssetKey[];
export type MonthRow = { month: number; total: number; amounts: Partial<Record<AssetKey, number>> };
export type Transaction = {
  id: number;
  name: string;
  date: string;
  member: "CK" | "VK" | "GIA_DINH" | "CON";
  note: string;
};
export type CapitalRow = Transaction & { month: number; asset: AssetKey; amount: number };

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
export const money = (amount: number) => number.format(amount) + " đ";
export const percent = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 }).format;

export function yearlyReport(items: (Transaction & ValuedInvestment)[]) {
  const months: MonthRow[] = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, total: 0, amounts: {} }));
  const rows: CapitalRow[] = [];
  const actual: Partial<Record<AssetKey, number>> = {};
  let total = 0;
  for (const item of items) {
    const month = months[Number(item.date.slice(5, 7)) - 1];
    if (!month) continue;

    // Realized interest changes savings progress, but is not a new capital contribution.
    const flow = savingCashFlow(item);
    if (flow !== null) {
      actual.SAVING = (actual.SAVING ?? 0) + Math.round(flow);
      continue;
    }
    const amount = Math.round(assetInvestmentCost(item));
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const asset = assetKeys.find(key => key === item.type) ?? "OTHER";
    rows.push({ ...item, month: month.month, asset, amount });
    actual[asset] = (actual[asset] ?? 0) + amount;
    month.amounts[asset] = (month.amounts[asset] ?? 0) + amount;
    month.total += amount;
    total += amount;
  }
  const active = months.filter(month => month.total > 0).length;
  return { months, rows, actual, total, average: active ? total / active : 0 };
}
