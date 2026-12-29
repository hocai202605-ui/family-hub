"use client";

import { useEffect, useState } from "react";
import { assetHistoryPoints, type toSnapshotHistory } from "@/app/api/investments/snapshots/snapshot-utils";
import { formatDisplayDate } from "@/lib/display-date";

type Snapshot = ReturnType<typeof toSnapshotHistory>[number];
const money = (value: number) => new Intl.NumberFormat("vi-VN", {
  style: "currency", currency: "VND", maximumFractionDigits: 0,
}).format(value);
const shortMoney = (value: number) => new Intl.NumberFormat("vi-VN", {
  notation: "compact", maximumFractionDigits: 1,
}).format(value);
const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;

export function MonthlyAssetHistory({ today, currentTotal }: { today: string; currentTotal: number | null }) {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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

  const { points: history, baselineDate } = assetHistoryPoints(snapshots, today, currentTotal);
  const historyStatus = loading
    ? <p className="py-2 text-sm text-slate-500" role="status">Đang tải lịch sử tài sản…</p>
    : error
      ? <div role="alert" className="py-2 text-sm text-slate-500">{error} <button type="button" className="font-semibold underline" onClick={() => setAttempt((value) => value + 1)}>Thử lại</button></div>
      : null;
  if (!history.length) return historyStatus ?? <p className="py-2 text-sm text-slate-500">Chưa có dữ liệu tổng tài sản.</p>;

  const width = Math.max(320, history.length * 66 + 85);
  const height = 240;
  const left = 65, right = width - 20, top = 25, bottom = height - 35;
  const min = Math.min(0, ...history.map((item) => item.totalAssets));
  const max = Math.max(0, ...history.map((item) => item.totalAssets));
  const range = max - min || 1;
  const y = (value: number) => bottom - (value - min) / range * (bottom - top);
  const points = history.map((item, index) => ({
    ...item,
    x: history.length > 1 ? left + index / (history.length - 1) * (right - left) : (left + right) / 2,
    y: y(item.totalAssets),
  }));
  const savedPoints = points.filter((item) => item.id !== "today");
  const lastSaved = savedPoints[savedPoints.length - 1];
  const todayPoint = points.find((item) => item.id === "today");
  const line = savedPoints.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const selected = history.find((item) => item.id === selectedId) ?? history[history.length - 1];
  const missingMonths = snapshots.length > 1 && monthIndex(snapshots[snapshots.length - 1].month) - monthIndex(snapshots[0].month) + 1 !== snapshots.length;

  return <div>
    {historyStatus}
    <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
      <span className="text-slate-500">{selected.id === "today" ? "Hiện tại" : "Đã chốt"} · {formatDisplayDate(selected.date)}</span>
      <strong className="text-slate-900">{money(selected.totalAssets)}</strong>
      {selected.change !== null && <span className={selected.change < 0 ? "text-rose-600" : "text-emerald-600"}>
        {selected.change > 0 ? "+" : ""}{money(selected.change)}{selected.changePercent !== null ? ` (${selected.changePercent > 0 ? "+" : ""}${selected.changePercent.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%)` : ""} so với {selected.comparisonDate ? formatDisplayDate(selected.comparisonDate) : "mốc trước"}
      </span>}
      {selected.change === null && !loading && !error && (
        <span className="text-slate-500">{selected.id === "today"
          ? `Chưa có mốc ngày ${formatDisplayDate(baselineDate)} để so sánh.`
          : "Chưa có mốc trước để so sánh."}</span>
      )}
    </div>
    {history.length > 1 && <p className="mb-2 text-xs text-slate-500">Chọn một mốc trên biểu đồ hoặc trong bảng để xem chi tiết.</p>}
    <div className="overflow-x-auto">
      <svg aria-label="Biểu đồ tổng tài sản theo mốc chốt và giá trị hiện tại" viewBox={`0 0 ${width} ${height}`} className="w-full" style={{ minWidth: width, minHeight: 220 }}>
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const value = min + range * fraction;
          return <g key={fraction}>
            <line x1={left} y1={y(value)} x2={right} y2={y(value)} stroke="#e2e8f0" strokeDasharray="4 3" />
            <text x={left - 8} y={y(value) + 4} textAnchor="end" className="fill-slate-400 text-[10px]">{shortMoney(value)}</text>
          </g>;
        })}
        {savedPoints.length > 1 && <path d={line} fill="none" stroke="#8b5cf6" strokeWidth="2.5" strokeLinejoin="round" />}
        {lastSaved && todayPoint && <line x1={lastSaved.x} y1={lastSaved.y} x2={todayPoint.x} y2={todayPoint.y} stroke="#0f766e" strokeWidth="2" strokeDasharray="4 4" />}
        {points.map((point) => <g key={point.id}>
          {point.id === selected.id && <line x1={point.x} x2={point.x} y1={top} y2={bottom} stroke="#a78bfa" strokeDasharray="3 3" />}
          <circle cx={point.x} cy={point.y} r={point.id === selected.id ? 6 : 4} fill={point.id === "today" ? "#0f766e" : "#8b5cf6"} stroke="white" strokeWidth="2" pointerEvents="none" />
          <circle aria-label={`${point.id === "today" ? "Hiện tại" : "Đã chốt"} ${formatDisplayDate(point.date)}: ${money(point.totalAssets)}`} className="cursor-pointer" cx={point.x} cy={point.y} fill="transparent" onClick={() => setSelectedId(point.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(point.id); } }} onMouseEnter={() => setSelectedId(point.id)} r="18" role="button" tabIndex={0}>
            <title>{formatDisplayDate(point.date)}: {money(point.totalAssets)}</title>
          </circle>
          <text x={point.x} y={height - 10} textAnchor={point.x === right ? "end" : "middle"} className="fill-slate-500 text-[10px]">{point.id === "today" ? "Hôm nay" : formatDisplayDate(point.date).slice(3)}</text>
        </g>)}
      </svg>
    </div>
    {missingMonths && <p className="mb-2 text-xs text-amber-700">Có tháng chưa có mốc chốt. Các số liệu lịch sử so với mốc đã lưu liền trước.</p>}
    <div className="mt-3 max-h-64 overflow-auto">
      <table className="w-full whitespace-nowrap text-right text-xs">
        <thead className="sticky top-0 bg-white text-slate-500"><tr>
          <th scope="col" className="py-2 text-left">Ngày</th>
          <th scope="col" className="px-3 py-2">Tổng tài sản</th>
          <th scope="col" className="px-3 py-2">Tăng/giảm</th>
          <th scope="col" className="py-2">%</th>
        </tr></thead>
        <tbody>{[...history].reverse().map((item) => <tr key={item.id} className={item.id === selected.id ? "border-t border-slate-100 bg-purple-50" : "border-t border-slate-100"}>
          <td className="py-2 text-left" title={item.capturedAt ? `Chốt lúc ${new Date(item.capturedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}` : "Giá trị hiện tại"}>
            <button aria-pressed={item.id === selected.id} className="font-medium text-purple-700 underline" onClick={() => setSelectedId(item.id)} type="button">{formatDisplayDate(item.date)}{item.id === "today" ? " · Hiện tại" : ""}</button>
          </td>
          <td className="px-3 py-2 font-semibold text-slate-900">{money(item.totalAssets)}</td>
          <td className={`px-3 py-2 ${item.change !== null && item.change < 0 ? "text-rose-600" : "text-emerald-600"}`}>
            {item.change === null ? "—" : `${item.change > 0 ? "+" : ""}${money(item.change)}`}
            {item.comparisonDate && <span className="block text-slate-500">so với {formatDisplayDate(item.comparisonDate)}</span>}
          </td>
          <td className="py-2">{item.changePercent === null ? "—" : `${item.changePercent > 0 ? "+" : ""}${item.changePercent.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
