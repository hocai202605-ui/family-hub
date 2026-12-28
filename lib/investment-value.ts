export type ValuedInvestment = {
  type: string;
  quantity: number;
  purchasePrice: number;
  currentPrice: number;
  interestRate?: number | null;
  term?: string | null;
};

/** Same net-asset valuation for the live dashboard and saved monthly history. */
export function assetPresentValue(item: ValuedInvestment): number {
  const price = item.currentPrice > 0 ? item.currentPrice : item.purchasePrice;
  if (item.type === "DEBT") return -price * item.quantity;
  if (item.type === "DEBT_INTEREST") return 0;
  if (item.type === "SAVING" && item.interestRate && item.term) {
    const principal = item.purchasePrice * item.quantity;
    return principal + principal * (item.interestRate / 100) / 12 * Number(item.term);
  }
  if (["OTHER", "REAL_ESTATE", "OVERDRAFT_REPAY", "CAKE_BONUS", "COMMISSION"].includes(item.type)) {
    return (item.currentPrice - item.purchasePrice) * item.quantity;
  }
  return price * item.quantity;
}
