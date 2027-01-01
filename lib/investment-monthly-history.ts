import { assetInvestmentCost, assetPresentValue, type ValuedInvestment } from "./investment-value";

type DatedInvestment = ValuedInvestment & { id: number; name: string; date: string };

export type InvestmentMonth = {
  month: string;
  assets: number;
  capital: number;
};

const tradedTypes = new Set(["GOLD", "STOCK", "FUND_DCDS", "FUND_ETF_VN30", "CRYPTO"]);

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

export function overviewAssetValue(item: DatedInvestment, cutoff: string) {
  if (item.type !== "SAVING") return assetPresentValue(item);

  const maturity = savingMaturityDate(item.date, item.term);
  if (!maturity || !item.interestRate) return assetPresentValue({ ...item, term: null });

  const principal = assetInvestmentCost(item);
  const started = Date.parse(item.date);
  const ends = Date.parse(maturity);
  const elapsed = Math.max(0, Math.min(Date.parse(cutoff), ends) - started);
  return principal + (assetPresentValue(item) - principal) * (elapsed / (ends - started));
}

function monthIndex(date: string) {
  const [year, month] = date.split("-").map(Number);
  return year * 12 + month - 1;
}

function quoteKey(item: DatedInvestment) {
  const name = item.name.trim().toLocaleLowerCase("vi");
  return `${item.type}:${name}`;
}

export function buildInvestmentMonthlyHistory(investments: DatedInvestment[], today: string): InvestmentMonth[] {
  const dated = investments
    .filter((item) => item.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const currentMonth = monthIndex(today);
  // Include prior empty months so the fixed ranges always contain calendar months.
  const firstMonth = Math.min(currentMonth - 11, monthIndex(dated[0]?.date ?? today));
  const points: InvestmentMonth[] = [];
  const quotes = new Map<string, number>();
  const quantities = new Map<string, number>();
  const savings: DatedInvestment[] = [];
  let index = 0;
  let capital = 0;
  let fixedAssets = 0;
  let currentTradedAssets = 0;

  for (let month = firstMonth; month <= currentMonth; month++) {
    const isCurrent = month === currentMonth;
    const cutoff = isCurrent ? today : new Date(Date.UTC(Math.floor(month / 12), month % 12 + 1, 0)).toISOString().slice(0, 10);

    while (index < dated.length && dated[index].date <= cutoff) {
      const item = dated[index++];
      capital += overviewInvestmentCost(item);
      if (tradedTypes.has(item.type)) {
        const key = quoteKey(item);
        if (item.purchasePrice > 0) quotes.set(key, item.purchasePrice);
        quantities.set(key, (quantities.get(key) ?? 0) + item.quantity);
        currentTradedAssets += assetPresentValue(item);
      } else if (item.type === "SAVING") {
        savings.push(item);
      } else {
        fixedAssets += assetPresentValue(item);
      }
    }

    // A dated purchase is the only historical price observation in the transaction dataset.
    let tradedAssets = currentTradedAssets;
    if (!isCurrent) {
      tradedAssets = 0;
      for (const [key, quantity] of quantities) {
        tradedAssets += quantity * (quotes.get(key) ?? 0);
      }
    }

    const savingAssets = savings.reduce((total, item) => total + overviewAssetValue(item, cutoff), 0);
    points.push({ month: cutoff.slice(0, 7), assets: Math.round(fixedAssets + tradedAssets + savingAssets), capital: Math.round(capital) });
  }

  return points;
}
