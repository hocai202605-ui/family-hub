"use client";

import { useEffect, useMemo, useState } from "react";
import { vietnamToday } from "@/lib/vietnam-date";
import { money, percent, yearlyReport } from "@/lib/yearly-investment";
import { Icon } from "./icons";
import type { Investment } from "./investment-dashboard";
import { InvestmentYearTargets, type TargetRow } from "./investment-year-targets";
import { CapitalChart } from "./capital-chart";
import { InvestmentHistory } from "./investment-history";

export function YearlyInvestmentDashboard() {
  const currentYear = Number(vietnamToday().slice(0, 4));
  const [year, setYear] = useState(String(currentYear));

  return (
    <div className="flex w-full min-w-0 flex-col gap-3 px-2.5 py-2">
      <header className="flex items-center justify-between gap-2 rounded-xl border border-amber-100 bg-white p-3 shadow-sm">
        <div>
          <p className="text-xs font-semibold text-amber-700">Đầu tư</p>
          <h1 className="text-xl font-bold text-slate-950 md:text-2xl">Báo cáo năm {year}</h1>
        </div>
        <label className="flex shrink-0 flex-col gap-1 text-xs font-medium text-slate-600 md:flex-row md:items-center md:gap-2">
          Chọn năm
          <select className="rounded-lg border bg-white p-2 text-sm" value={year} onChange={e => setYear(e.target.value)}>
            {[-2, -1, 0, 1].map(offset => <option key={offset}>{currentYear + offset}</option>)}
          </select>
        </label>
      </header>
      <Report key={year} year={year} />
    </div>
  );
}

function Report({ year }: { year: string }) {
  const [month, setMonth] = useState(0);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [targets, setTargets] = useState<TargetRow[]>([]);
  const [status, setStatus] = useState("Đang tải báo cáo năm…");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const [capital, plan] = await Promise.all([
          fetch(`/api/investments?year=${year}`, { signal }),
          fetch(`/api/investments/targets?year=${year}`, { signal }),
        ]);
        if (!capital.ok) throw new Error("Không tải được danh mục đầu tư.");
        const data = await capital.json();
        setInvestments(data.investments);
        if (!plan.ok) throw new Error("Không tải được mục tiêu năm.");
        setTargets((await plan.json()).targets);
        setStatus("");
      } catch (error) {
        if (!signal.aborted) setStatus(error instanceof Error ? error.message : "Không tải được báo cáo năm.");
      }
    }
    void load();
    return () => controller.abort();
  }, [year]);

  const { rows, actual, months, total, average } = useMemo(() => yearlyReport(investments), [investments]);
  const planned = targets.filter(row => row.targetValue > 0);
  const goal = planned.reduce((sum, row) => sum + row.targetValue, 0);
  const reached = planned.filter(row => (actual[row.type] ?? 0) >= row.targetValue).length;

  return (
    <>
      {status && <p role="status" className="text-sm text-slate-600">{status}</p>}
      <section className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
        <Kpi icon="wallet" label="Tổng vốn đầu tư năm" value={money(total)}
          hint={goal ? `Đạt ${percent(total / goal)} kế hoạch năm` : "Chưa đặt kế hoạch năm"} />
        <Kpi icon="check" label="Loại đã đạt mục tiêu" value={goal ? `${reached}/${planned.length}` : "—"} hint="Các loại đã đặt mục tiêu" />
        <Kpi icon="target" label="Tổng vốn dự kiến" value={goal ? money(goal) : "—"} hint="Tổng mục tiêu năm" />
      </section>
      <section className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <CapitalChart {...{ year, months, average, month, setMonth }} />
        <InvestmentYearTargets
          actuals={actual}
          targets={targets}
          year={year}
          onSaved={saved => setTargets(current => [...current.filter(row => row.type !== saved.type), saved])}
        />
      </section>
      <InvestmentHistory {...{ rows, month, setMonth }} />
    </>
  );
}

function Kpi({
  icon,
  label,
  value,
  hint,
}: {
  icon: "wallet" | "check" | "target";
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm first:col-span-2 md:first:col-span-1">
      <div className="flex items-start gap-3">
        <span className="hidden h-9 w-9 shrink-0 lg:grid place-items-center rounded-lg bg-emerald-50 text-emerald-700">
          <Icon className="h-5 w-5" name={icon} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-1 break-words text-base font-bold tabular-nums xl:text-xl text-slate-950">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{hint}</p>
        </div>
      </div>
    </div>
  );
}
