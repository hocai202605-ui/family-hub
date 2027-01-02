"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, BookOpen, CalendarDays, CircleCheck, LayoutGrid, Table2, Target } from "lucide-react";
import { fetchGrowthYear, type GrowthMember, type GrowthYearMonthRow, type GrowthYearResponse } from "@/lib/growth-api";
import { goalStats, type GrowthGoal } from "@/lib/growth-goals";
import { vietnamToday } from "@/lib/vietnam-date";
import { YearlyGrowthGoals } from "./yearly-growth-goals";

const habitBar: Record<string, string> = {
  amber: "bg-amber-500", emerald: "bg-emerald-500", sky: "bg-sky-500",
  violet: "bg-violet-500", rose: "bg-rose-500", slate: "bg-slate-500",
};
const card = "min-w-0 rounded-xl border border-slate-200 bg-white p-3 md:p-4";
const toggle = "inline-flex items-center justify-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold text-slate-600 aria-pressed:bg-white aria-pressed:text-teal-800 aria-pressed:shadow-sm";
const percent = (done: number, total: number) => total ? Math.round(100 * done / total) : 0;
const habitRate = (r: GrowthYearMonthRow) => percent(r.habitDone, r.habitTotal);
type ReportProps = { year: string; member: "CK" | "VK"; canOpenDaily: boolean };

export function YearlyCalendarDashboard({ defaultMember, canOpenDaily }: { defaultMember: GrowthMember; canOpenDaily: boolean }) {
  const router = useRouter();
  const query = useSearchParams();
  const current = Number(vietnamToday().slice(0, 4));
  const years = Array.from({ length: 11 }, (_, i) => String(current - 7 + i));
  const year = years.find(y => y === query.get("year")) ?? String(current);
  const selected = query.get("member");
  const member = selected === "VK" || selected === "CK" ? selected : defaultMember === "VK" ? "VK" : "CK";
  function filter(y: string, m: string) {
    router.replace("/personal-growth/yearly?year=" + y + "&member=" + m, { scroll: false });
  }

  return <div className="min-w-0 space-y-3 p-3 text-slate-900 md:p-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-bold"><span className="text-sm font-medium text-slate-500">Phát triển bản thân · </span>Báo cáo năm</h1>
      <div className="flex items-center gap-3">
        <div role="group" aria-label="Thành viên" className="flex rounded-lg bg-slate-100 p-1">
          {["CK", "VK"].map(m => <button key={m} className={toggle} onClick={() => filter(year, m)} aria-pressed={member === m}>{m}</button>)}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">Chọn năm
          <select value={year} className="rounded-lg border bg-white p-2 font-semibold text-slate-900" onChange={e => filter(e.target.value, member)}>
            {years.map(y => <option key={y}>{y}</option>)}
          </select>
        </label>
      </div>
    </header>
    <Report key={year + member} year={year} member={member} canOpenDaily={canOpenDaily} />
  </div>;
}

function Report({ year, member, canOpenDaily }: ReportProps) {
  const [data, setData] = useState<GrowthYearResponse>();
  const [goals, setGoals] = useState<GrowthGoal[]>([]);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    Promise.all([
      fetchGrowthYear(year, member),
      fetch("/api/growth/yearly/goals?year=" + year + "&member=" + member).then(res => {
        if (!res.ok) throw new Error("Không tải được mục tiêu");
        return res.json() as Promise<GrowthGoal[]>;
      }),
    ]).then(([report, items]) => {
      if (active) {
        setGoals(items);
        setData(report);
      }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [year, member, retry]);

  if (failed) return <p role="alert" className={card}>Không tải được báo cáo. <button className="font-semibold text-teal-700" onClick={() => setRetry(retry + 1)}>Thử lại</button></p>;
  if (!data) return <p role="status" className={card}>Đang tải báo cáo…</p>;
  const annual = goalStats(goals.filter(g => !g.quarter));
  const quarterly = goalStats(goals.filter(g => g.quarter));
  const s = data.summary;
  const metrics = [
    { label: "Thói quen hoàn thành", value: percent(s.habitDone, s.habitTotal) + "%", detail: s.habitDone + "/" + s.habitTotal + " ô đã tích", icon: CircleCheck, color: "text-emerald-600" },
    { label: "Sự kiện trong năm", value: s.eventCount, detail: "Sự kiện gia đình", icon: CalendarDays, color: "text-amber-600" },
    { label: "Ngày có nhật ký", value: s.logDays, detail: "Đã ghi chép", icon: BookOpen, color: "text-indigo-600" },
    { label: "Kế hoạch hoàn thành", value: goalStats(goals).progress + "%", detail: annual.done + "/" + annual.total + " mục tiêu năm · " + quarterly.done + "/" + quarterly.total + " mục tiêu quý", icon: Target, color: "text-teal-600" },
  ];
  return <>
    <section className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
      {metrics.map(({ label, value, detail, icon: Icon, color }) => <article key={label} className={card}>
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600"><Icon size={16} className={"shrink-0 " + color} />{label}</div>
        <p className="my-1 text-2xl font-bold tabular-nums">{value}</p>
        <p className="text-[11px] text-slate-500">{detail}</p>
      </article>)}
    </section>
    <YearlyGrowthGoals goals={goals} setGoals={setGoals} year={year} member={member} />
    <HabitCharts data={data} />
    <MonthList rows={data.months} member={member} canOpenDaily={canOpenDaily} />
  </>;
}

function HabitCharts({ data }: { data: GrowthYearResponse }) {
  return <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
    <div className={card}>
      <h2 className="font-bold">Thói quen theo tháng</h2>
      <div className="relative mt-5 grid h-48 grid-cols-12 gap-1">
        {[0, 25, 50, 75, 100].map(y => <div key={y} className="absolute w-full border-t border-dashed border-slate-200" style={{ bottom: y + "%" }} />)}
        {data.months.map(r => <div key={r.month} className="relative flex min-w-0 items-end justify-center"
          title={"Tháng " + r.month + " · " + r.habitDone + "/" + r.habitTotal + " ô đã tích"}>
          <div className="relative w-3/4 max-w-8 rounded-t bg-teal-500" style={{ height: habitRate(r) + "%" }}>
            <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-[9px] font-semibold text-teal-800 xl:text-[10px]">{habitRate(r)}%</span>
          </div>
          <span className="absolute -bottom-5 text-[10px] text-slate-500">T{r.month}</span>
        </div>)}
      </div>
      <p className="mt-8 text-xs text-slate-500">Tỷ lệ ô đã tích tính đến hôm nay.</p>
    </div>
    <div className={card}>
      <h2 className="font-bold">Từng thói quen trong năm</h2>
      <div className="mt-4 max-h-60 space-y-4 overflow-y-auto pr-1">
        {!data.habits.length && <p className="text-sm text-slate-500">Chưa có thói quen trong năm này.</p>}
        {data.habits.map(h => <div key={h.name}>
          <div className="mb-1 flex justify-between gap-2 text-xs font-medium">
            <span className="min-w-0 break-words">{h.name}</span>
            <span className="shrink-0 text-slate-500">{h.done}/{h.total} · <b className="text-slate-800">{percent(h.done, h.total)}%</b></span>
          </div>
          <div className="h-2 rounded-full bg-slate-100"><div className={"h-full rounded-full " + (habitBar[h.color] ?? "bg-teal-500")} style={{ width: percent(h.done, h.total) + "%" }} /></div>
        </div>)}
      </div>
    </div>
  </section>;
}

const columns = ["Tháng", "Thói quen %", "Nhật ký", "Sự kiện", "Kế hoạch tháng"];
function MonthList({ rows, member, canOpenDaily }: { rows: GrowthYearMonthRow[]; member: GrowthMember; canOpenDaily: boolean }) {
  const [table, setTable] = useState(false);
  const [sort, setSort] = useState({ index: 0, dir: 1 });
  const value = (r: GrowthYearMonthRow) => [r.month, habitRate(r), r.logDays, r.eventCount, percent(r.planDone, r.planTotal)][sort.index];
  const href = (r: GrowthYearMonthRow) => "/personal-growth?month=" + r.monthKey + "&member=" + member;
  return <section className={card}>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">Nhật ký & kế hoạch theo tháng</h2>
      <div className="flex rounded-lg bg-slate-100 p-1">
        <button className={toggle} aria-pressed={!table} onClick={() => setTable(false)}><LayoutGrid size={14} />Grid</button>
        <button className={toggle} aria-pressed={table} onClick={() => setTable(true)}><Table2 size={14} />Table</button>
      </div>
    </div>
    {table ? <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-right text-sm tabular-nums">
        <thead className="bg-slate-50 text-xs text-slate-600"><tr>
          {columns.map((label, index) => {
            const active = sort.index === index;
            const Arrow = !active ? ArrowUpDown : sort.dir === 1 ? ArrowUp : ArrowDown;
            return <th key={label} className="p-2 first:text-left" aria-sort={!active ? "none" : sort.dir === 1 ? "ascending" : "descending"}>
              <button className="inline-flex items-center gap-1" onClick={() => setSort({ index, dir: active ? -sort.dir : 1 })}>{label}<Arrow size={13} /></button>
            </th>;
          })}
        </tr></thead>
        <tbody>{[...rows].sort((a,b) => (value(a) - value(b)) * sort.dir).map(r => <tr key={r.month} className="border-t">
          <td className="p-2 text-left font-medium">{canOpenDaily ? <Link className="text-teal-700 hover:underline" href={href(r)}>Tháng {r.month}</Link> : "Tháng " + r.month}</td>
          <td className="p-2">{habitRate(r)}%</td><td className="p-2">{r.logDays}</td><td className="p-2">{r.eventCount}</td><td className="p-2">{r.planDone}/{r.planTotal}</td>
        </tr>)}</tbody>
      </table>
    </div> : <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-3 lg:grid-cols-4">
      {rows.map(r => {
        const progress = percent(r.habitDone + r.planDone, r.habitTotal + r.planTotal);
        const style = "min-w-0 rounded-xl border p-2.5 md:p-3";
        const content = <>
          <div className="flex flex-wrap items-center justify-between gap-1 text-sm font-bold">Tháng {r.month}
            <span className="rounded-full bg-teal-50 px-2 py-1 text-[11px] text-teal-800" title="Thói quen hoàn thành">{habitRate(r)}%</span>
          </div>
          <dl className="my-3 space-y-1 text-xs text-slate-500">
            {[[ "Nhật ký", r.logDays ], [ "Sự kiện", r.eventCount ], [ "Kế hoạch tháng", r.planDone + "/" + r.planTotal ]].map(([name, number]) =>
              <div className="flex flex-wrap justify-between gap-1" key={name}><dt>{name}</dt><dd className="font-semibold tabular-nums text-slate-800">{number}</dd></div>)}
          </dl>
          <div className="h-1 rounded-full bg-slate-100" title={"Thói quen và kế hoạch tháng · " + progress + "%"}>
            <div className="h-full rounded-full bg-teal-500" style={{ width: progress + "%" }} />
          </div>
        </>;
        return canOpenDaily ? <Link key={r.month} href={href(r)} prefetch={false} className={style + " transition hover:border-teal-400 hover:shadow-sm"}>{content}</Link>
          : <article key={r.month} className={style}>{content}</article>;
      })}
    </div>}
  </section>;
}
