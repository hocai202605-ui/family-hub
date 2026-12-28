"use client";

import { useEffect, useState } from "react";
import type { toSnapshotHistory } from "@/app/api/investments/snapshots/snapshot-utils";

type Snapshot = ReturnType<typeof toSnapshotHistory>[number];
const money = (value: number) => new Intl.NumberFormat("vi-VN", {
  style: "currency", currency: "VND", maximumFractionDigits: 0,
}).format(value);
const monthLabel = (month: string) => `${month.slice(5)}/${month.slice(0, 4)}`;
const shortMoney = (value: number) => new Intl.NumberFormat("vi-VN", {
  notation: "compact", maximumFractionDigits: 1,
}).format(value);
const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;

export function MonthlyAssetHistory() {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/investments/snapshots", { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Không thể tải lịch sử tài sản.");
        if (!controller.signal.aborted) setSnapshots(data.snapshots);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Không thể tải lịch sử tài sản.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  if (loading) return <p className="py-2 text-sm text-slate-400">Đang tải lịch sử tài sản…</p>;
  if (error) return <div role="alert" className="py-2 text-sm text-slate-500">{error} <button type="button" className="font-semibold underline" onClick={() => setAttempt((value) => value + 1)}>Thử lại</button></div>;
  if (snapshots.length === 0) return <p className="py-2 text-sm text-slate-500">Chưa có mốc tài sản đã chốt; hệ thống tự lưu vào ngày 1 hằng tháng.</p>;

  const width = Math.max(320, snapshots.length * 60 + 85);
  const height = 240;
  const left = 65, right = width - 20, top = 25, bottom = height - 35;
  const min = Math.min(0, ...snapshots.map((item) => item.totalAssets));
  const max = Math.max(0, ...snapshots.map((item) => item.totalAssets));
  const range = max - min || 1;
  const first = monthIndex(snapshots[0].month);
  const span = monthIndex(snapshots[snapshots.length - 1].month) - first;
  const y = (value: number) => bottom - (value - min) / range * (bottom - top);
  const points = snapshots.map((item) => ({
    ...item,
    x: span ? left + (monthIndex(item.month) - first) / span * (right - left) : (left + right) / 2,
    y: y(item.totalAssets),
  }));
  const line = points.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const selected = snapshots.find((item) => item.month === selectedMonth) ?? snapshots[snapshots.length - 1];
  const missingMonths = span + 1 !== snapshots.length;

  return <div>
    <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span className="text-slate-500">Mốc {monthLabel(selected.month)}:</span>
      <strong className="text-slate-900">{money(selected.totalAssets)}</strong>
      {selected.change !== null && <span className={selected.change < 0 ? "text-rose-600" : "text-emerald-600"}>
        {selected.change > 0 ? "+" : ""}{money(selected.change)}{selected.changePercent !== null ? ` (${selected.changePercent > 0 ? "+" : ""}${selected.changePercent.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%)` : ""} so với {selected.previousMonth ? monthLabel(selected.previousMonth) : "mốc trước"}
      </span>}
      {selected.change === null && <span className="text-slate-500">Chưa có mốc trước để so sánh.</span>}
    </div>
    <p className="mb-2 text-xs text-slate-500">Chạm vào một mốc trên biểu đồ hoặc chọn tháng bên dưới để xem chi tiết.</p>
    <div className="overflow-x-auto">
      <svg aria-label="Biểu đồ tổng tài sản theo các mốc đã chốt hằng tháng" viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ minWidth: width, minHeight: 220 }}>
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const value = min + range * fraction;
          return <g key={fraction}>
            <line x1={left} y1={y(value)} x2={right} y2={y(value)} stroke="#e2e8f0" strokeDasharray="4 3" />
            <text x={left - 8} y={y(value) + 4} textAnchor="end" className="fill-slate-400 text-[10px]">{shortMoney(value)}</text>
          </g>;
        })}
        <path d={`${line} L${points[points.length - 1].x},${y(0)} L${points[0].x},${y(0)} Z`} fill="#818cf8" opacity="0.12" />
        <path d={line} fill="none" stroke="#8b5cf6" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((point, index) => <g key={point.month}>
          {point.month === selected.month && <line x1={point.x} x2={point.x} y1={top} y2={bottom} stroke="#a78bfa" strokeDasharray="3 3" />}
          <circle cx={point.x} cy={point.y} r={point.month === selected.month ? 6 : 4} fill="#8b5cf6" stroke="white" strokeWidth="2" pointerEvents="none" />
          <circle aria-label={`Tháng ${monthLabel(point.month)}: ${money(point.totalAssets)}`} className="cursor-pointer" cx={point.x} cy={point.y} fill="transparent" onClick={() => setSelectedMonth(point.month)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedMonth(point.month); } }} onMouseEnter={() => setSelectedMonth(point.month)} r="18" role="button" tabIndex={0}>
            <title>{monthLabel(point.month)}: {money(point.totalAssets)}</title>
          </circle>
          {(index % Math.max(1, Math.ceil(points.length / 12)) === 0 || index === points.length - 1) && <text x={point.x} y={height - 10} textAnchor="middle" className="fill-slate-500 text-[10px]">{monthLabel(point.month)}</text>}
        </g>)}
      </svg>
    </div>
    {missingMonths && <p className="mb-2 text-xs text-amber-700">Có tháng chưa có mốc chốt. Mức tăng giảm so sánh với mốc đã lưu gần nhất.</p>}
    <div className="mt-3 max-h-64 overflow-auto">
      <table className="w-full whitespace-nowrap text-right text-xs">
        <thead className="sticky top-0 bg-white text-slate-500"><tr>
          <th scope="col" className="py-2 text-left">Tháng</th>
          <th scope="col" className="px-3 py-2">Tổng tài sản</th>
          <th scope="col" className="px-3 py-2">Tăng/giảm so với mốc trước</th>
          <th scope="col" className="py-2">%</th>
        </tr></thead>
        <tbody>{[...snapshots].reverse().map((item) => <tr key={item.month} className={item.month === selected.month ? "border-t border-slate-100 bg-purple-50" : "border-t border-slate-100"}>
          <td className="py-2 text-left" title={`Chốt lúc ${new Date(item.capturedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`}><button aria-pressed={item.month === selected.month} className="font-medium text-purple-700 underline" onClick={() => setSelectedMonth(item.month)} type="button">{monthLabel(item.month)}</button></td>
          <td className="px-3 py-2 font-semibold text-slate-900">{money(item.totalAssets)}</td>
          <td className={`px-3 py-2 ${item.change !== null && item.change < 0 ? "text-rose-600" : "text-emerald-600"}`}>
            {item.change === null ? "—" : `${item.change > 0 ? "+" : ""}${money(item.change)}`}
          </td>
          <td className="py-2">{item.changePercent === null ? "—" : `${item.changePercent > 0 ? "+" : ""}${item.changePercent.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
