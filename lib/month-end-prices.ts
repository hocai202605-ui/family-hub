import { PRIVATE_GOLD_DISCOUNT } from "./gold-pricing";

export type MonthEndPrices = Record<string, Record<string, { date: string; price: number }>>;

export function marketKey(item: { type: string; name: string }) {
  const name = item.name.trim().toLocaleUpperCase("vi").replace(/\s+/g, " ");
  switch (item.type) {
    case "GOLD":
      if (["PHÚ QUÝ", "VÀNG PHÚ QUÝ"].includes(name)) return "PQ";
      if (["TƯ NHÂN", "VÀNG TƯ NHÂN", "MUA VÀNG"].includes(name)) return "PRIVATE";
      return "Vàng " + name;
    case "STOCK": return "HOSE:" + name;
    case "FUND_ETF_VN30": return "HOSE:E1VFVN30";
    case "FUND_DCDS": return "DCDS";
    case "CRYPTO": return "Crypto " + name;
    default: return null;
  }
}

export function closingPrice(prices: MonthEndPrices, key: string, month: string) {
  const quote = prices[key === "PRIVATE" ? "PQ" : key]?.[month];
  if (!quote || quote.date.slice(0, 7) !== month) return null;
  const price = key === "PRIVATE" ? quote.price - PRIVATE_GOLD_DISCOUNT : quote.price;
  return Number.isFinite(price) && price > 0 ? price : null;
}
