import { useEffect, useRef, useState } from "react";
import { assetKeys, assets, money, percent, type MonthRow } from "@/lib/yearly-investment";

const compact = new Intl.NumberFormat("vi-VN", { notation: "compact", maximumFractionDigits: 1 });

function slices(row: MonthRow) {
  return assetKeys.filter(key => row.amounts[key]).map(key => ({
    ...assets[key], amount: row.amounts[key] ?? 0,
  }));
}

export function CapitalChart({ year, months, average, month, setMonth }: {
  year: string;
  months: MonthRow[];
  average: number;
  month: number;
  setMonth: (month: number) => void;
}) {
  const [ratio, setRatio] = useState(false);
  const [preview, setPreview] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const area = viewport.current;
    if (!area) return;
    const width = area.scrollWidth / months.length;
    const left = (month - 1) * width;
    if (!month || left < area.scrollLeft || left + width > area.scrollLeft + area.clientWidth) {
      area.scrollTo({ left: Math.max(0, left - (area.clientWidth - width) / 2), behavior: "smooth" });
    }
  }, [month, months.length]);

  const peak = Math.max(1, ...months.map(row => row.total));
  const selected = months[month - 1];
  const tip = months[preview - 1];
  const title = (row: MonthRow) => `Tháng ${String(row.month).padStart(2, "0")}/${year}`;

  return (
    <div className="flex min-w-0 flex-col rounded-2xl border bg-white p-3 shadow-sm md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Cơ cấu vốn 12 tháng</h2>
        <div className="ml-auto flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
          {["Số tiền (đ)", "Tỷ trọng (%)"].map((label, i) => (
            <button key={label} type="button" aria-pressed={ratio === Boolean(i)} onClick={() => setRatio(Boolean(i))}
              className="rounded-md px-2 py-1.5 text-slate-500 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-sm">
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="my-3 flex items-center gap-2 text-xs text-slate-600">
        {!ratio && average > 0 ? <><span className="w-6 border-t-2 border-dashed border-slate-600" />Trung bình tháng có đầu tư · {money(average)}</> :
          "Chọn một tháng để xem chi tiết và lọc giao dịch."}
      </p>
      <div className="relative flex min-h-[244px] flex-1 gap-1" onMouseLeave={() => setPreview(0)}>
        <div className="flex w-12 shrink-0 flex-col justify-between pb-7 text-right text-[10px] text-slate-500">
          {[1, .75, .5, .25, 0].map(n => <span key={n}>{ratio ? percent(n) : compact.format(peak * n)}</span>)}
        </div>
        <div ref={viewport} className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:thin]" onTouchMove={() => setPreview(0)}>
          <div className="relative mt-[7px] mb-[35px] flex min-w-[432px] flex-1 md:min-w-[360px]">
            {[0, 25, 50, 75, 100].map(n => <span key={n} className="absolute inset-x-0 border-t border-slate-100" style={{ bottom: n + "%" }} />)}
            {months.map(row => (
              <button key={row.month} type="button" aria-label={title(row) + ", " + money(row.total)} aria-pressed={month === row.month}
                className="relative flex flex-1 flex-col items-center justify-end rounded-md outline-none transition-opacity hover:bg-slate-100/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400 aria-pressed:bg-amber-50"
                style={{ opacity: month && month !== row.month ? .45 : 1 }}
                onPointerEnter={e => { if (e.pointerType === "mouse") setPreview(row.month); }}
                onFocus={() => setPreview(row.month)} onBlur={() => setPreview(0)}
                onClick={() => { setMonth(row.month); setPreview(row.month); }}
                onKeyDown={e => { if (e.key === "Escape") setPreview(0); }}>
                {row.total > 0 && (
                  <span className="flex w-[73%] max-w-12 flex-col-reverse overflow-hidden rounded-t-md transition-[height]"
                    style={{ height: ratio ? "100%" : (row.total / peak * 100) + "%", minHeight: 2 }}>
                    {slices(row).map(slice => <span key={slice.label} style={{ backgroundColor: slice.color, flex: slice.amount / row.total }} />)}
                  </span>
                )}
                <span className={`absolute top-full mt-1 rounded px-1 text-xs font-semibold ${month === row.month ? "bg-amber-100 text-amber-900" : "text-slate-600"}`}>T{row.month}</span>
              </button>
            ))}
            {!ratio && average > 0 && <span className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-slate-600" style={{ bottom: (average / peak * 100) + "%" }} />}
          </div>
        </div>
        {tip && (
          <div role="tooltip" className={`pointer-events-none absolute bottom-full mb-1 z-20 md:bottom-auto md:top-1 w-72 max-w-full rounded-xl bg-slate-900/95 p-3 text-xs text-white shadow-lg ${preview > 6 ? "left-0" : "right-0"}`}>
            <strong>{title(tip)}</strong>
            <div className="mb-1 flex justify-between border-b border-white/20 py-1">Tổng vốn <b>{money(tip.total)}</b></div>
            {slices(tip).map(slice => (
              <div key={slice.label} className="flex items-center gap-1 py-0.5 tabular-nums">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: slice.color }} />
                {slice.label}<span className="ml-auto">{money(slice.amount)} · {percent(slice.amount / tip.total)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="my-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
        {assetKeys.map(key => (
          <span key={key} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: assets[key].color }} />{assets[key].label}</span>
        ))}
      </div>
      <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
        {selected ? <>
          <div className="flex flex-wrap justify-between gap-1 font-semibold text-slate-900">
            {title(selected)} · {money(selected.total)}
            <button type="button" className="text-amber-800" onClick={() => setMonth(0)}>Xem cả năm</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {slices(selected).map(slice => (
              <span key={slice.label} className="inline-flex items-center gap-1 rounded-full border bg-white px-2 py-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: slice.color }} />
                {slice.label}: {money(slice.amount)}
              </span>
            ))}
            {!selected.total && "Chưa phát sinh giao dịch."}
          </div>
        </> : "Vốn đầu tư chỉ gồm tiền gốc, không bao gồm tiền thấu chi, thưởng và lãi."}
      </div>
    </div>
  );
}
