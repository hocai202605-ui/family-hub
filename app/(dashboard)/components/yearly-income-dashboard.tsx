"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDisplayDate } from "@/lib/display-date";
import { Icon, IconName } from "./icons";

type Category = string;
type FamilyMember = "CK" | "VK" | "CON";
type CategoryMeta = {
  id: Category;
  label: string;
  icon: IconName;
  badge: string;
  chart: string;
};

type Income = {
  id: number;
  amount: number;
  category: Category;
  member: FamilyMember;
  note: string;
  date: string;
};

const fallbackCategoryMeta: Omit<CategoryMeta, "id" | "label"> = {
  icon: "banknote",
  badge: "bg-slate-100 text-slate-700 ring-slate-200",
  chart: "#64748b",
};

const defaultCategories: CategoryMeta[] = [
  { id: "Salary", label: "Lương", icon: "briefcase", badge: "bg-blue-50 text-blue-700 ring-blue-100", chart: "#3b82f6" },
  { id: "Freelance", label: "Làm thêm", icon: "sparkles", badge: "bg-violet-50 text-violet-700 ring-violet-100", chart: "#8b5cf6" },
  { id: "Bonus", label: "Thưởng", icon: "gift", badge: "bg-rose-50 text-rose-700 ring-rose-100", chart: "#f43f5e" },
  { id: "Investment", label: "Đầu tư", icon: "barChart", badge: "bg-emerald-50 text-emerald-700 ring-emerald-100", chart: "#10b981" },
  { id: "Gift", label: "Biếu tặng", icon: "heart", badge: "bg-amber-50 text-amber-700 ring-amber-100", chart: "#f59e0b" },
  { id: "Income_Others", label: "Khác", icon: "banknote", badge: "bg-slate-100 text-slate-700 ring-slate-200", chart: "#64748b" },
];

const familyMembers: FamilyMember[] = ["CK", "VK", "CON"];

const memberMeta: Record<FamilyMember, { label: string; role: string; badge: string; dot: string; chart: string }> = {
  CK: {
    label: "CK",
    role: "Chồng",
    badge: "bg-blue-50 text-blue-700 ring-blue-100",
    dot: "bg-blue-500",
    chart: "#3b82f6",
  },
  VK: {
    label: "VK",
    role: "Vợ",
    badge: "bg-pink-50 text-pink-700 ring-pink-100",
    dot: "bg-pink-500",
    chart: "#ec4899",
  },
  CON: {
    label: "CON",
    role: "Con",
    badge: "bg-lime-50 text-lime-700 ring-lime-100",
    dot: "bg-lime-500",
    chart: "#84cc16",
  },
};

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function currency(value: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

function inputClass() {
  return "h-9 min-w-0 rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-950 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";
}

function downloadIncomeExcel(rows: Income[], year: string, categoryMeta: Record<string, CategoryMeta>) {
  const cell = (value: string) => `<Cell><Data ss:Type="String">${value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")}</Data></Cell>`;
  const headers = ["Ngày", "Danh mục", "Thành viên", "Ghi chú", "Số tiền"].map(cell).join("");
  const data = rows.map((item) => `<Row>${cell(formatDisplayDate(item.date))}${cell(categoryMeta[item.category]?.label ?? item.category)}${cell(memberMeta[item.member]?.label ?? item.member)}${cell(item.note)}<Cell ss:StyleID="vnd"><Data ss:Type="Number">${item.amount}</Data></Cell></Row>`).join("");
  const total = rows.reduce((sum, item) => sum + item.amount, 0);
  const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="vnd"><NumberFormat ss:Format="#,##0"/></Style></Styles><Worksheet ss:Name="Khoan thu"><Table><Row>${cell(`Thu nhập năm ${year}`)}</Row><Row>${headers}</Row>${data}<Row>${cell("Tổng")}${cell("")}${cell("")}${cell("")}<Cell ss:StyleID="vnd"><Data ss:Type="Number">${total}</Data></Cell></Row></Table></Worksheet></Workbook>`;
  const url = URL.createObjectURL(new Blob(["\uFEFF", xml], { type: "application/vnd.ms-excel;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `thu-nhap-${year}.xls`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function compactCurrency(value: number) {
  if (value >= 1000000) return (value / 1000000).toFixed(1).replace(/\.0$/, "") + "Tr";
  if (value >= 1000) return (value / 1000).toFixed(0) + "K";
  return value.toString();
}

function chartAmount(value: number) {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(value);
}

function calculateTicks(maxVal: number, tickCount = 4) {
  if (maxVal <= 0) return [0, 5000000, 10000000, 15000000].reverse();
  const rawStep = maxVal / (tickCount - 1);
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalizedStep = rawStep / magnitude;
  let niceStep = 10;
  if (normalizedStep <= 1) niceStep = 1;
  else if (normalizedStep <= 2) niceStep = 2;
  else if (normalizedStep <= 5) niceStep = 5;
  niceStep *= magnitude;
  const ticks = [];
  for (let i = tickCount - 1; i >= 0; i--) {
    ticks.push(i * niceStep);
  }
  return ticks;
}


function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-full bg-slate-100", className)}>
      <div className="h-full bg-slate-800 transition-all duration-500 ease-in-out" style={{ width: `${value}%` }} />
    </div>
  );
}

function MemberIncomeDonut({
  data,
  total,
}: {
  data: Array<{ member: FamilyMember; amount: number; count: number; percent: number }>;
  total: number;
}) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const segments = data.filter((item) => item.amount > 0);

  return (
    <div className="grid gap-3 sm:grid-cols-[144px_minmax(0,1fr)] sm:items-center">
      <div className="relative mx-auto h-36 w-36">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180">
          <circle cx="90" cy="90" fill="none" r={radius} stroke="#f1f5f9" strokeWidth="22" />
          {segments.map((item) => {
            const length = total > 0 ? (item.amount / total) * circumference : 0;
            const meta = memberMeta[item.member];
            const segment = (
              <circle
                key={item.member}
                cx="90"
                cy="90"
                fill="none"
                r={radius}
                stroke={meta.chart}
                strokeDasharray={`${length} ${circumference}`}
                strokeDashoffset={-offset}
                strokeLinecap="round"
                strokeWidth="22"
              />
            );
            offset += length;
            return segment;
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Theo TV</p>
            <p className="mt-1 text-sm font-bold text-slate-950" title={currency(total)}>{compactCurrency(total)}</p>
          </div>
        </div>
      </div>
      <div className="space-y-2">
        {data.map((item) => {
          const meta = memberMeta[item.member];
          return (
            <div key={item.member}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-2 font-medium text-slate-800">
                  <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: meta.chart }} />
                  {meta.label} · {meta.role}
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold text-slate-800">{currency(item.amount)}</p>
                  <p className="text-xs text-slate-500">
                    {item.percent}% · {item.count} khoản
                  </p>
                </div>
              </div>
              <Progress className="mt-1 h-1.5" value={item.percent} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function IncomeDonut({ data, total, categoryMeta }: { data: Array<{ category: Category; amount: number }>; total: number; categoryMeta: Record<string, CategoryMeta> }) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="grid gap-3 sm:grid-cols-[144px_minmax(0,1fr)] sm:items-center">
      <div className="relative mx-auto h-36 w-36">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180">
          <circle cx="90" cy="90" fill="none" r={radius} stroke="#f1f5f9" strokeWidth="22" />
          {data.map((item) => {
            const length = total > 0 ? (item.amount / total) * circumference : 0;
            const meta = categoryMeta[item.category] ?? { id: item.category, label: item.category, ...fallbackCategoryMeta };
            const segment = (
              <circle
                key={item.category} cx="90" cy="90" fill="none" r={radius}
                stroke={meta.chart} strokeDasharray={`${length} ${circumference}`} strokeDashoffset={-offset} strokeLinecap="round" strokeWidth="22"
              />
            );
            offset += length;
            return segment;
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tổng thu</p>
            <p className="mt-1 text-sm font-bold text-slate-950" title={currency(total)}>{compactCurrency(total)}</p>
          </div>
        </div>
      </div>
      <div className="space-y-2">
        {data.map((item) => {
          const percent = total ? Math.round((item.amount / total) * 100) : 0;
          const meta = categoryMeta[item.category] ?? { id: item.category, label: item.category, ...fallbackCategoryMeta };
          return (
            <div key={item.category}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-2 font-medium text-slate-800">
                  <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: meta.chart }} />
                  {meta.label}
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold text-slate-800">{currency(item.amount)}</p>
                  <p className="text-xs text-slate-500">{percent}%</p>
                </div>
              </div>
              <Progress className="mt-1 h-1.5" value={percent} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function YearlyIncomeDashboard() {
  const currentYear = new Date().getFullYear().toString();
  const [year, setYear] = useState(currentYear);
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [categories, setCategories] = useState<CategoryMeta[]>(defaultCategories);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [monthFilter, setMonthFilter] = useState("all");
  const [memberFilter, setMemberFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sort, setSort] = useState<{ field: "date" | "amount"; direction: "asc" | "desc" }>({ field: "amount", direction: "desc" });

  const availableYears = useMemo(() => {
    const y = parseInt(currentYear);
    return [y - 2, y - 1, y, y + 1].map(String);
  }, [currentYear]);

  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      setIsLoading(true);
      setLoadError(false);
      setIncomes([]);
      try {
        const [incomeRes, catRes] = await Promise.all([
          fetch(`/api/incomes?year=${year}`),
          fetch("/api/categories?type=INCOME"),
        ]);
        if (!incomeRes.ok) throw new Error("Không thể tải danh sách thu nhập.");
        const data = await incomeRes.json();
        if (cancelled) return;
        setIncomes(data.incomes || []);
        if (catRes.ok) {
          const data = await catRes.json();
          if (cancelled) return;
          if (data.categories && data.categories.length > 0) {
            setCategories(data.categories);
          }
        }
      } catch (err) {
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    fetchData();
    return () => { cancelled = true; };
  }, [year]);

  const categoryMeta = useMemo(() =>
    categories.reduce<Record<string, CategoryMeta>>((meta, category) => {
      meta[category.id] = category;
      return meta;
    }, {}),
    [categories]
  );

  const { totalIncome, averageIncome, highestMonth, monthlyData, categoryData, incomeByMember } = useMemo(() => {
    const totalIncome = incomes.reduce((sum, item) => sum + item.amount, 0);
    const averageIncome = Math.round(totalIncome / 12);
    
    const monthlyMap: Record<number, number> = {};
    for (let i = 1; i <= 12; i++) monthlyMap[i] = 0;
    
    const categoryMap: Record<string, number> = {};

    incomes.forEach(inc => {
      const m = new Date(inc.date).getUTCMonth() + 1; // 1-12
      monthlyMap[m] += inc.amount;
      categoryMap[inc.category] = (categoryMap[inc.category] || 0) + inc.amount;
    });

    const monthlyData = Object.keys(monthlyMap).map(k => ({
      month: parseInt(k),
      amount: monthlyMap[parseInt(k)]
    })).sort((a, b) => a.month - b.month);

    let highestMonth = { month: 1, amount: 0 };
    monthlyData.forEach(m => {
      if (m.amount > highestMonth.amount) {
        highestMonth = m;
      }
    });

    const categoryData = Object.keys(categoryMap).map(k => ({
      category: k,
      amount: categoryMap[k]
    })).sort((a, b) => b.amount - a.amount);

    const incomeByMember = familyMembers.map((member) => {
      const memberIncomes = incomes.filter((item) => item.member === member);
      const amount = memberIncomes.reduce((sum, item) => sum + item.amount, 0);
      const count = memberIncomes.length;
      const percent = totalIncome > 0 ? Math.round((amount / totalIncome) * 100) : 0;
      return { member, amount, count, percent };
    });

    return { totalIncome, averageIncome, highestMonth, monthlyData, categoryData, incomeByMember };
  }, [incomes]);

  const filteredIncomes = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("vi");
    return incomes.filter((item) =>
      (monthFilter === "all" || Number(item.date.slice(5, 7)) === Number(monthFilter)) &&
      (memberFilter === "all" || item.member === memberFilter) &&
      (categoryFilter === "all" || item.category === categoryFilter) &&
      (!search || item.note.toLocaleLowerCase("vi").includes(search) || (categoryMeta[item.category]?.label ?? item.category).toLocaleLowerCase("vi").includes(search)),
    ).sort((a, b) => {
      const comparison = sort.field === "amount" ? a.amount - b.amount : a.date.localeCompare(b.date);
      return (sort.direction === "asc" ? comparison : -comparison) || b.id - a.id;
    });
  }, [categoryFilter, categoryMeta, incomes, memberFilter, monthFilter, query, sort]);
  const filteredTotal = useMemo(() => filteredIncomes.reduce((sum, item) => sum + item.amount, 0), [filteredIncomes]);

  function toggleSort(field: "date" | "amount") {
    setSort((current) => ({ field, direction: current.field === field && current.direction === "desc" ? "asc" : "desc" }));
  }

  const maxMonthAmount = Math.max(...monthlyData.map(d => d.amount), 1);
  const ticks = useMemo(() => calculateTicks(maxMonthAmount, 4), [maxMonthAmount]);
  const chartMax = ticks[0];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">Báo cáo năm {year}</h1>
          <p className="text-sm text-slate-500">Tổng quan tình hình thu nhập cả năm</p>
        </div>
        <div className="flex items-center gap-3">
          <label htmlFor="year-select" className="text-sm font-medium text-slate-700">Chọn năm</label>
          <select
            id="year-select"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="h-10 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          >
            {availableYears.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
              <Icon className="h-5 w-5" name="banknote" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Tổng thu nhập năm</p>
              <p className="text-xl font-bold text-slate-950">{currency(totalIncome)}</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-50 text-blue-600">
              <Icon className="h-5 w-5" name="barChart" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Trung bình tháng</p>
              <p className="text-xl font-bold text-slate-950">{currency(averageIncome)}</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-50 text-amber-600">
              <Icon className="h-5 w-5" name="sparkles" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Tháng cao nhất (T{highestMonth.month})</p>
              <p className="text-xl font-bold text-slate-950">{currency(highestMonth.amount)}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-semibold text-slate-950">Thu nhập theo thành viên</h2>
          <MemberIncomeDonut data={incomeByMember} total={totalIncome} />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-semibold text-slate-950">Cơ cấu theo danh mục</h2>
          <IncomeDonut data={categoryData} total={totalIncome} categoryMeta={categoryMeta} />
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-semibold text-slate-950">Biểu đồ thu nhập 12 tháng</h2>
        <div className="flex h-[240px] w-full gap-2">
          <div className="flex h-full w-12 shrink-0 flex-col justify-between pb-[1.75rem] text-right text-xs font-medium text-slate-400">
            {ticks.map((tick, i) => (
              <span key={i} className="mt-1 leading-none">
                {compactCurrency(tick)}
              </span>
            ))}
          </div>
          <div className="relative flex flex-1 items-end justify-between gap-1 pb-6">
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-[1.75rem]">
              {ticks.map((tick, i) => (
                <div
                  key={i}
                  className={cn(
                    "w-full border-t border-slate-200",
                    i === ticks.length - 1 ? "mb-[1px]" : "mt-1.5 border-dashed",
                  )}
                />
              ))}
            </div>
            {monthlyData.map((item) => {
              const heightPercent = chartMax > 0 ? (item.amount / chartMax) * 100 : 0;
              return (
                <div
                  key={item.month}
                  className="group relative z-10 flex h-full w-full flex-col items-center justify-end gap-1 hover:z-30 focus-within:z-30"
                  tabIndex={0}
                  aria-label={`Tháng ${item.month}: ${currency(item.amount)}`}
                >
                  <span className="whitespace-nowrap text-[9px] font-semibold text-slate-500">{chartAmount(item.amount)}</span>
                  <div
                    className="w-full max-w-[40px] rounded-t-md bg-emerald-500 transition-all group-hover:bg-emerald-600"
                    style={{ height: `${Math.max(heightPercent, 2)}%` }}
                  >
                    <div className="pointer-events-none absolute -top-10 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded bg-slate-800 px-2 py-1 text-xs text-white shadow-md group-hover:block group-focus:block">
                      Tháng {item.month}: {currency(item.amount)}
                      <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800" />
                    </div>
                  </div>
                  <span className="text-xs font-medium text-slate-500">T{item.month}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-950">Danh sách khoản thu trong năm</h2>
            <p className="text-sm text-slate-500">{filteredIncomes.length} khoản · tổng {currency(filteredTotal)}</p>
          </div>
          <button className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50" disabled={isLoading || loadError || filteredIncomes.length === 0} onClick={() => downloadIncomeExcel(filteredIncomes, year, categoryMeta)} type="button">
            <Icon className="h-4 w-4" name="download" /> Xuất Excel
          </button>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2 xl:flex xl:overflow-x-auto">
          <input aria-label="Tìm ghi chú hoặc danh mục" className={cn(inputClass(), "col-span-2 w-full xl:min-w-[140px] xl:flex-1")} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm ghi chú, danh mục..." type="search" value={query} />
          <select aria-label="Lọc theo tháng" className={cn(inputClass(), "w-full xl:w-32 xl:shrink-0")} onChange={(event) => setMonthFilter(event.target.value)} value={monthFilter}>
            <option value="all">Tất cả tháng</option>
            {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => <option key={month} value={month}>T{month}</option>)}
          </select>
          <select aria-label="Lọc theo danh mục" className={cn(inputClass(), "w-full xl:w-36 xl:shrink-0")} onChange={(event) => setCategoryFilter(event.target.value)} value={categoryFilter}>
            <option value="all">Tất cả danh mục</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
          </select>
          <select aria-label="Lọc theo thành viên" className={cn(inputClass(), "col-span-2 w-full xl:w-36 xl:shrink-0")} onChange={(event) => setMemberFilter(event.target.value)} value={memberFilter}>
            <option value="all">Tất cả thành viên</option>
            {familyMembers.map((member) => <option key={member} value={member}>{memberMeta[member].label} - {memberMeta[member].role}</option>)}
          </select>
        </div>
        <div className="max-h-[28rem] overflow-auto">
          <table className="w-full min-w-[560px] table-fixed text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th aria-sort={sort.field === "date" ? (sort.direction === "asc" ? "ascending" : "descending") : "none"} className="w-28 pb-2 font-medium"><button onClick={() => toggleSort("date")} type="button">Ngày {sort.field === "date" ? (sort.direction === "asc" ? "↑" : "↓") : "↕"}</button></th>
                <th className="w-36 pb-2 font-medium">Danh mục</th>
                <th className="pb-2 font-medium">Ghi chú</th>
                <th aria-sort={sort.field === "amount" ? (sort.direction === "asc" ? "ascending" : "descending") : "none"} className="w-36 pb-2 text-right font-medium"><button onClick={() => toggleSort("amount")} type="button">Số tiền {sort.field === "amount" ? (sort.direction === "asc" ? "↑" : "↓") : "↕"}</button></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredIncomes.map((inc) => {
                const meta = categoryMeta[inc.category] ?? { label: inc.category, ...fallbackCategoryMeta };
                return (
                  <tr key={inc.id} className="transition-colors hover:bg-slate-50/50">
                    <td className="whitespace-nowrap py-2 text-slate-500">
                      {formatDisplayDate(inc.date)}
                    </td>
                    <td className="py-2 pr-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={cn("grid h-6 w-6 place-items-center rounded-md ring-1 ring-inset", meta.badge)}>
                          <Icon className="h-3.5 w-3.5" name={meta.icon} />
                        </span>
                        <span className="truncate font-medium text-slate-900" title={meta.label}>{meta.label}</span>
                      </div>
                    </td>
                    <td className="truncate py-2 pr-2 text-slate-600" title={inc.note}>{inc.note}</td>
                    <td className="whitespace-nowrap py-2 text-right font-bold text-slate-900">{currency(inc.amount)}</td>
                  </tr>
                );
              })}
              {filteredIncomes.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500">
                    {isLoading ? "Đang tải thu nhập..." : loadError ? "Không thể tải danh sách thu nhập." : "Không tìm thấy khoản thu phù hợp."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>

    </div>
  );
}
