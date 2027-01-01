"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { InvestmentMonth } from "@/lib/investment-monthly-history";

const assetsColor = "#0D9488";
const capitalColor = "#D97706";
const moneyFormat = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 });
const numberFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const percentFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

export function compactAssetValue(value: number) {
  const scale = Math.abs(value);
  if (scale >= 1e9) return numberFormat.format(value / 1e9) + "B";
  if (scale >= 1e6) return numberFormat.format(value / 1e6) + "M";
  if (scale >= 1e3) return numberFormat.format(value / 1e3) + "K";
  return numberFormat.format(value);
}

function signedMoney(value: number) {
  return (value > 0 ? "+" : "") + moneyFormat.format(value);
}

function percentage(change: number, baseline: number) {
  return baseline ? percentFormat.format(change / Math.abs(baseline) * 100) + "%" : null;
}

function changeText(change: number, baseline: number) {
  const percent = percentage(change, baseline);
  return [signedMoney(change), percent && "(" + percent + ")"].filter(Boolean).join(" ");
}

function changeColor(value: number) {
  return value < 0 ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800";
}

export function InvestmentOverviewKpis({ current, previous }: { current: InvestmentMonth; previous: InvestmentMonth }) {
  if (current.assets === null) return null;
  const change = previous.assets === null ? null : current.assets - previous.assets;
  const profit = current.assets - current.capital;
  const amountClass = "mt-1 break-words text-lg font-bold tabular-nums leading-tight sm:text-2xl";
  const badgeClass = "mt-2 inline-block max-w-full break-words rounded-md px-2 py-1 text-[11px] font-semibold leading-snug";
  const cardClass = "min-w-0 rounded-lg border border-slate-200 bg-white p-3 shadow-sm md:p-4";
  const profitBadge = <span className={badgeClass + " " + changeColor(profit)}>{changeText(profit, current.capital)}</span>;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      <section className={cardClass}>
        <h2 className="text-xs font-semibold text-slate-600"><span className="md:hidden">Tài sản hiện tại</span><span className="hidden md:inline">Tổng tài sản hiện tại</span></h2>
        <p className={amountClass + " text-teal-800"}>{moneyFormat.format(current.assets)}</p>
        {change !== null && previous.assets !== null && <>
          <div className={badgeClass + " " + changeColor(change)}>{changeText(change, previous.assets)}</div>
          <p className="mt-1 text-[11px] text-slate-500">So với tháng trước</p>
        </>}
      </section>
      <section className={cardClass}>
        <h2 className="text-xs font-semibold text-slate-600">Vốn đầu tư gốc</h2>
        <p className={amountClass + " text-amber-800"}>{moneyFormat.format(current.capital)}</p>
        <div className="md:hidden">{profitBadge}<p className="mt-1 text-[11px] text-slate-500">Lãi/Lỗ lũy kế</p></div>
      </section>
      <section className={cardClass + " hidden md:block"}>
        <h2 className="text-xs font-semibold text-slate-600">Lợi nhuận lũy kế</h2>
        <p className={amountClass + (profit < 0 ? " text-rose-800" : " text-emerald-800")}>{signedMoney(profit)}</p>
        <span className={badgeClass + " " + changeColor(profit)}>{percentage(profit, current.capital) ?? "—"}</span>
      </section>
    </div>
  );
}

const ranges = [
  { label: "6 tháng", count: 6 },
  { label: "12 tháng", count: 12 },
  { label: "Tất cả", count: null },
] as const;

function monthLabel(month: string) {
  const [year, number] = month.split("-");
  return number + "/" + year;
}

function smoothLine(points: { x: number; y: number }[]) {
  return points.map((point, index) => {
    if (!index) return "M " + point.x + " " + point.y;
    const previous = points[index - 1];
    const middle = (previous.x + point.x) / 2;
    return ["C", middle, previous.y, middle, point.y, point.x, point.y].join(" ");
  }).join(" ");
}

export function MonthlyAssetHistory({ history, firstMonth, loading, onRetry }: { history: InvestmentMonth[]; firstMonth: string; loading: boolean; onRetry: () => void }) {
  const [range, setRange] = useState<number | null>(12);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [availableWidth, setAvailableWidth] = useState(320);
  const [isMobile, setIsMobile] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const gradientId = useId();

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const desktop = window.matchMedia("(min-width: 768px)");
    const syncBreakpoint = () => setIsMobile(!desktop.matches);
    const observer = new ResizeObserver(() => setAvailableWidth(element.clientWidth));
    observer.observe(element);
    syncBreakpoint();
    desktop.addEventListener("change", syncBreakpoint);
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", syncBreakpoint);
    };
  }, []);

  const quarterly = range === null;
  const period = quarterly ? "quý" : "tháng";
  const months = quarterly
    ? history.filter(({ month }, index) => month >= firstMonth &&
        (Number(month.slice(5)) % 3 === 0 || index === history.length - 1))
    : history.slice(-range);

  function periodLabel(month: string, short = false) {
    if (!quarterly) return (short ? "" : "Tháng ") + monthLabel(month);
    const quarter = Math.ceil(Number(month.slice(5)) / 3);
    return (short ? "Q" : "Quý ") + quarter + "/" + month.slice(0, 4);
  }

  const height = 260;
  const top = 36;
  const bottom = height - 36;
  const isCompact = availableWidth < 480;
  const monthSpacing = isMobile ? 64 : quarterly ? 49 : 29;
  const width = Math.max(availableWidth, range === 6 ? 0 : (months.length - 1) * monthSpacing + 76);
  const left = isCompact ? 43 : 51;
  const right = width - 25;
  // Include zero for context, including months with negative net assets.
  const min = Math.min(0, ...months.map((point) => Math.min(point.assets ?? point.capital, point.capital)));
  const max = Math.max(0, ...months.map((point) => Math.max(point.assets ?? point.capital, point.capital)));
  const span = max - min;
  const y = (value: number) => span ? bottom - (value - min) / span * (bottom - top) : (top + bottom) / 2;
  const step = months.length > 1 ? (right - left) / (months.length - 1) : right - left;
  const points = months.map((point, index) => ({
    ...point,
    x: months.length > 1 ? left + index * step : (left + right) / 2,
    assetY: point.assets === null ? null : y(point.assets),
    capitalY: y(point.capital),
  }));
  const segments: { x: number; y: number }[][] = [];
  let segment: { x: number; y: number }[] = [];
  for (const point of points) {
    if (point.assetY === null) {
      segment = [];
      continue;
    }
    if (!segment.length) segments.push(segment);
    segment.push({ x: point.x, y: point.assetY });
  }
  const capitalLine = smoothLine(points.map((point) => ({ x: point.x, y: point.capitalY })));
  const missing = Array.from(new Set(months.flatMap((point) => point.missing)));
  const selected = points.find((point) => point.month === selectedMonth);
  const scrollLeft = scroller.current?.scrollLeft ?? 0;
  const tooltipWidth = Math.min(208, availableWidth - 12);
  const tooltipX = selected ? Math.min(availableWidth - tooltipWidth - 4, Math.max(4, selected.x - scrollLeft - tooltipWidth / 2)) : 0;

  function selectRange(count: number | null) {
    setRange(count);
    setSelectedMonth(null);
    if (scroller.current) scroller.current.scrollLeft = 0;
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div>
          <h2 className="text-base font-bold text-slate-950 lg:text-lg">Biến động tài sản theo {period}</h2>
          <p className="mt-1 text-xs text-slate-600">{quarterly ? "Số dư cuối từng quý từ Q1/2025. Quý hiện tại tính đến hôm nay." : "So sánh Vốn đầu tư gốc vs Giá trị tài sản hiện tại qua từng tháng"}</p>
        </div>
        <div aria-label="Khoảng thời gian" className="ml-auto inline-flex rounded-lg bg-slate-100 p-0.5" role="group">
          {ranges.map(({ label, count }) => (
            <button aria-pressed={range === count} className={"whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-semibold " + (range === count ? "bg-white text-teal-800 shadow-sm" : "text-slate-600 hover:text-slate-900")} key={label} onClick={() => selectRange(count)} type="button">{label}</button>
          ))}
        </div>
      </div>
      <div className="relative min-w-0" onPointerLeave={(event) => { if (event.pointerType === "mouse") setSelectedMonth(null); }}>
        <div className="overflow-x-auto overscroll-x-contain [scrollbar-width:thin]" onScroll={() => setSelectedMonth(null)} ref={scroller}>
          <svg aria-label={"Biểu đồ giá trị tài sản và vốn đầu tư theo " + period} className="block max-w-none motion-safe:animate-[asset-chart-in_250ms_ease-out]" height={height} key={range ?? "all"} viewBox={`0 0 ${width} ${height}`} width={width}>
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={assetsColor} stopOpacity=".23" />
                <stop offset="100%" stopColor={assetsColor} stopOpacity=".025" />
              </linearGradient>
            </defs>
            {(span ? [min, min + span / 3, min + span * 2 / 3, max] : [min]).map((value) => (
              <g key={value}>
                <line stroke="#e2e8f0" strokeDasharray="4 4" x1={left} x2={right} y1={y(value)} y2={y(value)} />
                <text className="fill-slate-500 text-[10px]" textAnchor="end" x={left - 7} y={y(value) + 3}>{compactAssetValue(value)}</text>
              </g>
            ))}
            {segments.map((part) => {
              const line = smoothLine(part);
              const baseline = ["L", part[part.length - 1].x, y(0), "L", part[0].x, y(0), "Z"].join(" ");
              return <g key={part[0].x}>
                <path d={line + " " + baseline} fill={"url(#" + gradientId + ")"} />
                <path d={line} fill="none" stroke={assetsColor} strokeWidth="2.5" />
              </g>;
            })}
            <path d={capitalLine} fill="none" stroke={capitalColor} strokeDasharray="5 3" strokeWidth="2.2" />
            {points.map((point, index) => {
              const active = selectedMonth === point.month;
              const endpoint = index === 0 || index === points.length - 1;
              const showValues = endpoint || (!isMobile && (step >= 57 || (index % 2 === 0 && index < points.length - 2)));
              const showMonth = endpoint || step >= 43 || (index % 2 === 0 && index < points.length - 2);
              const close = point.assetY !== null && Math.abs(point.assetY - point.capitalY) < 26;
              const assetAbove = point.assetY !== null && point.assetY <= point.capitalY;
              const fullLabel = point.assets === null
                ? `${periodLabel(point.month)}. Vốn đầu tư gốc ${moneyFormat.format(point.capital)}. Thiếu giá ${point.missing.join(", ")}`
                : `${periodLabel(point.month)}. Giá trị tài sản ${moneyFormat.format(point.assets)}. Vốn đầu tư gốc ${moneyFormat.format(point.capital)}. Lợi nhuận ${changeText(point.assets - point.capital, point.capital)}`;
              const hitStart = index ? point.x - step / 2 : 0;
              const hitEnd = index < points.length - 1 ? point.x + step / 2 : width;
              return (
                <g key={point.month}>
                  {active && <line stroke="#94a3b8" strokeDasharray="4 3" x1={point.x} x2={point.x} y1={top - 12} y2={bottom} />}
                  {point.assetY !== null && <circle cx={point.x} cy={point.assetY} fill={assetsColor} r={active ? 5 : 3.5} stroke="white" strokeWidth="1.25" />}
                  <circle cx={point.x} cy={point.capitalY} fill={point.assetY === point.capitalY ? "white" : capitalColor} r={point.assetY === point.capitalY ? 2 : active ? 5 : 3.5} stroke={point.assetY === point.capitalY ? capitalColor : "white"} strokeWidth="1.25" />
                  {showValues && (
                    <g className="text-[10px] font-semibold [paint-order:stroke] stroke-white [stroke-width:3px]" textAnchor="middle">
                      {point.assetY !== null && point.assets !== null && <text fill={assetsColor} x={point.x} y={point.assetY + (close && !assetAbove ? 15 : -9)}>{compactAssetValue(point.assets)}</text>}
                      <text fill={capitalColor} x={point.x} y={point.capitalY + (close && assetAbove ? 15 : -9)}>{compactAssetValue(point.capital)}</text>
                    </g>
                  )}
                  {showMonth && <text className="fill-slate-600 text-[10px]" textAnchor="middle" x={point.x} y={height - 7}>{periodLabel(point.month, true)}</text>}
                  <rect aria-label={fullLabel} aria-pressed={active} className="cursor-pointer focus-visible:stroke-teal-600" fill="transparent" height={height - 2} onBlur={() => setSelectedMonth(null)} onClick={() => setSelectedMonth(point.month)} onFocus={() => setSelectedMonth(point.month)} onKeyDown={(event) => {
                    if (event.key === "Escape") setSelectedMonth(null);
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedMonth(point.month);
                    }
                  }} onPointerEnter={(event) => { if (event.pointerType === "mouse") setSelectedMonth(point.month); }} role="button" rx={4} tabIndex={0} width={hitEnd - hitStart - 1} x={hitStart + 0.5} y={1} />
                </g>
              );
            })}
          </svg>
        </div>
        {selected && (
          <div className="pointer-events-none absolute z-10 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] leading-snug text-slate-700 shadow-lg" role="tooltip" style={{ left: tooltipX, top: Math.min(selected.assetY ?? selected.capitalY, selected.capitalY) < 120 ? Math.min(selected.assetY ?? selected.capitalY, selected.capitalY) + 12 : Math.min(selected.assetY ?? selected.capitalY, selected.capitalY) - 100, width: tooltipWidth }}>
            <p className="mb-1 font-bold text-slate-950">{periodLabel(selected.month)}</p>
            <p><span style={{ color: assetsColor }}>●</span> Giá trị tài sản <strong>{selected.assets === null ? "—" : moneyFormat.format(selected.assets)}</strong></p>
            <p><span style={{ color: capitalColor }}>●</span> Vốn đầu tư gốc <strong>{moneyFormat.format(selected.capital)}</strong></p>
            {selected.assets === null ? <p className="mt-1 text-amber-800">{loading ? "Đang tải giá…" : "Thiếu giá " + selected.missing.join(", ")}</p> :
            <p className={"mt-1 rounded px-1 py-0.5 font-semibold " + changeColor(selected.assets - selected.capital)}>Lợi nhuận {changeText(selected.assets - selected.capital, selected.capital)}</p>}
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-center gap-2 text-[10px] font-semibold text-slate-700 sm:gap-4 sm:text-xs">
        <span className="flex items-center gap-1"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: assetsColor }} />Giá trị tài sản hiện tại</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: capitalColor }} />Vốn đầu tư gốc</span>
      </div>
      {missing.length > 0 && <p role="status" className="mt-3 text-xs text-amber-800">
        {loading ? "Đang tải giá cuối tháng…" : <>Một số {period} thiếu giá {missing.join(", ")}. <button type="button" className="font-semibold underline" onClick={onRetry}>Thử lại</button></>}
      </p>}
      <p className="mt-3 text-xs leading-relaxed text-slate-500">Giá cuối {period} theo Phú Quý, CafeF và Fmarket. Vàng Tư Nhân quy đổi theo giá mua vào Phú Quý trừ 1 triệu đ/chỉ. {quarterly ? "Quý" : "Tháng"} này dùng giá đang lưu.</p>
      <style>{`@keyframes asset-chart-in { from { opacity: .45 } to { opacity: 1 } }`}</style>
    </>
  );
}
