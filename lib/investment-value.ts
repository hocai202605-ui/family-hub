export type ValuedInvestment = {
  sourceType?: string;
  type: string;
  quantity: number;
  purchasePrice: number;
  currentPrice: number;
  interestRate?: number | null;
  term?: string | null;
};

export function projectedInterest(principal: number, annualRate: number, months: number) {
  return Number.isFinite(months) && months > 0 ? principal * annualRate / 100 * months / 12 : 0;
}

export function savingCashFlow(item: ValuedInvestment) {
  if (item.type === "CAKE_BONUS") return (item.currentPrice || item.purchasePrice) * item.quantity;
  if (item.type === "OVERDRAFT_REPAY" || item.type === "DEBT_INTEREST") {
    return -(item.purchasePrice || item.currentPrice) * item.quantity;
  }
  return null;
}

export function assetInvestmentCost(item: ValuedInvestment): number {
  if (item.type === "SAVING" && item.sourceType === "overdraft") return 0;
  if (savingCashFlow(item) !== null || item.type === "DEBT" || item.type === "LOAN") return 0;
  return item.purchasePrice * item.quantity;
}

export function assetInvestmentPnl(item: ValuedInvestment): number {
  const flow = savingCashFlow(item);
  if (flow !== null) return flow;
  if (["DEBT", "LOAN", "SAVING"].includes(item.type)) return 0;
  const price = ["OTHER", "REAL_ESTATE", "COMMISSION"].includes(item.type)
    ? item.currentPrice
    : item.currentPrice > 0 ? item.currentPrice : item.purchasePrice;
  return (price - item.purchasePrice) * item.quantity;
}

/** Same net-asset valuation for the live dashboard and saved monthly history. */
export function assetPresentValue(item: ValuedInvestment): number {
  const price = item.currentPrice > 0 ? item.currentPrice : item.purchasePrice;
  if (item.type === "DEBT") return -price * item.quantity;
  if (item.type === "SAVING") return assetInvestmentCost(item);
  const flow = savingCashFlow(item);
  if (flow !== null) return flow;
  if (["OTHER", "REAL_ESTATE", "COMMISSION"].includes(item.type)) {
    return (item.currentPrice - item.purchasePrice) * item.quantity;
  }
  return price * item.quantity;
}
