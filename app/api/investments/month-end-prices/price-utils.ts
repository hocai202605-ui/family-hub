import { z } from "zod";
import { marketKey, type MonthEndPrices } from "@/lib/month-end-prices";

const close = z.object({ Symbol: z.string(), Ngay: z.string(), GiaDongCua: z.number().positive() });
const nav = z.object({ productId: z.literal(28), navDate: z.iso.date(), nav: z.number().positive() });

function isoDate(date: string) {
  const [day, month, year] = date.split("/");
  return [year, month, day].join("-");
}

async function request(url: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(5500),
    next: { revalidate: 86400 },
  });
  if (!response.ok) throw new Error("Historical quote unavailable");
  return response;
}

export async function fetchClose(key: string, end: string) {
  const month = end.slice(0, 7);
  if (key === "PQ") {
    const response = await request("https://giavang.phuquygroup.vn/XemLai?date=" + end);
    const html = await response.text();
    const date = html.match(/Giá vàng ngày\s+(\d{2}\/\d{2}\/\d{4})/i)?.[1];
    const buy = html.match(/<td\b[^>]*>\s*Nhẫn tròn Phú Quý 999\.9\s*<\/td>\s*<td\b[^>]*>\s*([\d,]+)\s*<\/td>/i)?.[1];
    const price = Number(buy?.replace(/,/g, ""));
    if (date && isoDate(date) === end && Number.isSafeInteger(price) && price > 0) return { date: end, price };
    return null;
  }

  if (key === "DCDS") {
    const response = await request("https://api.fmarket.vn/res/product/get-nav-history", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://fmarket.vn" },
      body: JSON.stringify({ productId: 28, fromDate: month.replace("-", "") + "01", toDate: end.replace(/-/g, "") }),
    });
    const { data } = await response.json();
    const rows = z.array(nav).parse(data);
    const latest = rows.filter((row) => row.navDate.startsWith(month) && row.navDate <= end)
      .sort((a, b) => b.navDate.localeCompare(a.navDate))[0];
    return latest ? { date: latest.navDate, price: latest.nav } : null;
  }

  if (!/^HOSE:[A-Z0-9]{3,12}$/.test(key)) return null;
  const symbol = key.slice(5);
  const [year, mm, day] = end.split("-");
  const params = new URLSearchParams({
    Symbol: symbol, PageIndex: "1", PageSize: "20",
    StartDate: mm + "/15/" + year, EndDate: mm + "/" + day + "/" + year,
  });
  const response = await request("https://cafef.vn/du-lieu/ajax/pagenew/datahistory/pricehistory.ashx?" + params, {
    headers: { Referer: "https://cafef.vn/" },
  });
  const { Data, Success } = await response.json();
  if (!Success || Data?.Index !== "VNINDEX") return null;
  const rows = z.array(close).parse(Data.Data);
  const latest = rows.filter((row) => row.Symbol === symbol)
    .map((row) => ({ date: isoDate(row.Ngay), price: Math.round(row.GiaDongCua * 1000) }))
    .filter((row) => z.iso.date().safeParse(row.date).success && row.date.startsWith(month) && row.date <= end)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return latest ?? null;
}

export async function loadCloses(items: { type: string; name: string; date: Date }[], today: string, archive: MonthEndPrices) {
  const prices: MonthEndPrices = {};
  const jobs = new Map<string, { key: string; end: string }>();
  for (const item of items) {
    const instrument = marketKey(item);
    if (!instrument) continue;
    const key = instrument === "PRIVATE" ? "PQ" : instrument;
    prices[key] ??= {};
    const end = new Date(item.date);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    while (end.toISOString().slice(0, 7) < today.slice(0, 7)) {
      const date = end.toISOString().slice(0, 10);
      const month = date.slice(0, 7);
      const saved = archive[key]?.[month];
      if (saved) prices[key][month] = saved;
      else jobs.set(key + month, { key, end: date });
      end.setUTCMonth(end.getUTCMonth() + 2, 0);
    }
  }
  const queue = Array.from(jobs.values()).sort((a, b) => b.end.localeCompare(a.end));
  async function worker() {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { key, end } = job;
      const quote = await fetchClose(key, end).catch(() => null);
      if (quote) prices[key][end.slice(0, 7)] = quote;
    }
  }
  await Promise.all(Array.from({ length: Math.min(queue.length, 4) }, worker));
  return prices;
}
