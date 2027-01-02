import { assetInvestmentCost, assetPresentValue, type ValuedInvestment } from "./investment-value";
import { marketKey, closingPrice, type MonthEndPrices } from "./month-end-prices";

type DatedInvestment = ValuedInvestment & { id: number; name: string; date: string };

export type InvestmentMonth = {
  month: string;
  assets: number | null;
  missing: string[];
  capital: number;
};

export function overviewInvestmentCost(item: ValuedInvestment) {
  return item.type === "LOAN" ? item.purchasePrice * item.quantity : assetInvestmentCost(item);
}

export function savingMaturityDate(date: string, term?: string | null) {
  const months = Number(term);
  if (!Number.isSafeInteger(months) || months < 1) return null;

  const [year, month, day] = date.split("-").map(Number);
  const maturity = new Date(Date.UTC(year, month + months, 0));
  if (!Number.isFinite(maturity.getTime()) || maturity.getUTCFullYear() > 9999) return null;

  maturity.setUTCDate(Math.min(day, maturity.getUTCDate()));
  return maturity.toISOString().slice(0, 10);
}

function monthIndex(date: string) {
  const [year, month] = date.split("-").map(Number);
  return year * 12 + month - 1;
}

export function buildInvestmentMonthlyHistory(
  investments: DatedInvestment[],
  today: string,
  prices: MonthEndPrices = {},
  currentPeriod: "asOfDate" | "portfolio" = "asOfDate",
): InvestmentMonth[] {
  const dated = [...investments]
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const currentMonth = monthIndex(today);
  // Include prior empty months so the fixed ranges always contain calendar months.
  const firstMonth = Math.min(currentMonth - 11, monthIndex(dated[0]?.date ?? today));
  const points: InvestmentMonth[] = [];
  const quantities = new Map<string, number>();
  let index = 0;
  let capital = 0;
  let fixedAssets = 0;
  let currentTradedAssets = 0;

  for (let month = firstMonth; month <= currentMonth; month++) {
    const isCurrent = month === currentMonth;
    const cutoff = isCurrent ? today : new Date(Date.UTC(Math.floor(month / 12), month % 12 + 1, 0)).toISOString().slice(0, 10);

    // The live portfolio reflects all saved entries. Closed months always respect their own cutoff.
    const live = isCurrent && currentPeriod === "portfolio";
    while (index < dated.length && (live || dated[index].date <= cutoff)) {
      const item = dated[index++];
      capital += overviewInvestmentCost(item);
      const key = marketKey(item);
      if (key) {
        quantities.set(key, (quantities.get(key) ?? 0) + item.quantity);
        currentTradedAssets += assetPresentValue(item);
      } else {
        fixedAssets += assetPresentValue(item);
      }
    }

    const missing = new Set<string>();
    let tradedAssets = currentTradedAssets;
    if (!isCurrent) {
      tradedAssets = 0;
      for (const [key, quantity] of quantities) {
        const price = closingPrice(prices, key, cutoff.slice(0, 7));
        if (price === null) {
          missing.add(key === "PRIVATE" || key === "PQ" ? "Phú Quý" : key.replace("HOSE:", ""));
        } else {
          tradedAssets += quantity * price;
        }
      }
    }

    points.push({
      month: cutoff.slice(0, 7),
      assets: missing.size ? null : Math.round(fixedAssets + tradedAssets),
      capital: Math.round(capital),
      missing: Array.from(missing),
    });
  }

  return points;
}
