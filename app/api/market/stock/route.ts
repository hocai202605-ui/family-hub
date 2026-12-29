import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAccess } from "@/lib/auth";
import { vietnamToday } from "@/lib/vietnam-date";

export const dynamic = "force-dynamic";

const symbolSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);
const historySchema = z.object({
  Success: z.literal(true),
  Data: z.object({ Index: z.string(), Data: z.array(z.unknown()) }),
});
const rowSchema = z.object({
  Symbol: z.string(),
  Ngay: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/),
  GiaDongCua: z.number().finite().positive(),
});
const dateSchema = z.iso.date();

export async function GET(request: NextRequest) {
  const auth = await requireApiAccess(request, "investments");
  if ("response" in auth) return auth.response;

  const parsed = symbolSchema.safeParse(request.nextUrl.searchParams.get("symbol"));
  if (!parsed.success) {
    return NextResponse.json({ error: "Mã cổ phiếu phải gồm 3 chữ cái." }, { status: 400 });
  }

  const symbol = parsed.data;
  const url = new URL("https://cafef.vn/du-lieu/ajax/pagenew/datahistory/pricehistory.ashx");
  url.search = new URLSearchParams({ Symbol: symbol, PageIndex: "1", PageSize: "5" }).toString();

  try {
    const response = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json", Referer: "https://cafef.vn/" },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error("Stock history unavailable");

    const { Data: history } = historySchema.parse(await response.json());
    const today = vietnamToday();
    let latest: { date: string; price: number } | undefined;
    if (history.Index === "VNINDEX") {
      for (const value of history.Data) {
        const row = rowSchema.safeParse(value);
        if (!row.success || row.data.Symbol !== symbol) continue;
        const [day, month, year] = row.data.Ngay.split("/");
        const date = `${year}-${month}-${day}`;
        if (date > today || !dateSchema.safeParse(date).success) continue;
        // CafeF publishes historical close prices in thousands of VND per share.
        const price = Math.round(row.data.GiaDongCua * 1000);
        if (!Number.isSafeInteger(price) || price <= 0) continue;
        if (!latest || date > latest.date) latest = { date, price };
      }
    }

    if (!latest) {
      return NextResponse.json({ error: `Không tìm thấy giá giao dịch HOSE của ${symbol}. Bạn có thể nhập giá thủ công.` }, { status: 404 });
    }
    return NextResponse.json({ symbol, exchange: "HOSE", ...latest });
  } catch {
    return NextResponse.json({ error: "Không tải được giá HOSE. Bạn có thể nhập giá thủ công." }, { status: 502 });
  }
}
