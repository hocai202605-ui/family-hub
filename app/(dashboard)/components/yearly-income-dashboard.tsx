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
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

function filterControlClass() {
  return "h-8 min-w-0 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";
}

function escapeCsvCell(value: string | number) {
  const raw = String(value ?? "").replace(/\r?\n/g, " ").trim();
  if (/[",\n;]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function downloadIncomeCsv(params: {
  rows: Income[];
  year: string;
  monthFilter: string;
  memberFilter: string;
  categoryFilter: string;
  categoryMeta: Record<string, CategoryMeta>;
}) {
  const { rows, year, monthFilter, memberFilter, categoryFilter, categoryMeta } = params;
  const total = rows.reduce((sum, item) => sum + item.amount, 0);

  const lines: string[] = [
    ["Ngày", "Danh mục", "Thành viên", "Ghi chú", "Số tiền (VND)"].map(escapeCsvCell).join(","),
    ...rows.map((item) => {
      const catLabel = categoryMeta[item.category]?.label ?? item.category;
      const member = memberMeta[item.member];
      const memberLabel = member ? `${member.label} - ${member.role}` : item.member;
      return [
        formatDisplayDate(item.date),
        catLabel,
        memberLabel,
        item.note,
        item.amount,
      ]
        .map(escapeCsvCell)
        .join(",");
    }),
    ["Tổng cộng", "", "", `${rows.length} khoản thu`, total].map(escapeCsvCell).join(","),
  ];

  const csvContent = `\uFEFF${lines.join("\r\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const parts = [`thu-nhap-${year}`];
  if (monthFilter !== "all") parts.push(`T${monthFilter}`);
  if (memberFilter !== "all") parts.push(memberFilter.toLowerCase());
  if (categoryFilter !== "all") parts.push(categoryFilter.toLowerCase());

  const link = document.createElement("a");
  link.href = url;
  link.download = `${parts.join("-")}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function compactCurrency(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    const v = abs / 1_000_000_000;
    return `${sign}${v >= 10 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, "")}B`;
  }
  if (abs >= 1_000_000) {
    const v = abs / 1_000_000;
    return `${sign}${v >= 10 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(0)}K`;
  }
  return value.toString();
}

function chartAmount(value: number) {
  if (value <= 0) return "";
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(value);
}

function calculateTicks(maxVal: number, tickCount = 4) {
  if (maxVal <= 0) return [0, 5_000_000, 10_000_000, 15_000_000].reverse();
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

function Progress({ value, color, className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-full bg-slate-100", className)}>
      <div
        className="h-full rounded-full bg-slate-800 transition-all duration-500 ease-in-out"
        style={{
          width: `${Math.min(Math.max(value, 0), 100)}%`,
          ...(color ? { backgroundColor: color } : {}),
        }}
      />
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
    <div className="grid gap-3 sm:grid-cols-[136px_minmax(0,1fr)] sm:items-center">
      <div className="relative mx-auto h-[136px] w-[136px] shrink-0">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180">
          <circle cx="90" cy="90" fill="none" r={radius} stroke="#f1f5f9" strokeWidth="22" />
          {segments.map((item) => {
            const length = total > 0 ? (item.amount / total) * circumference : 0;
            const meta = memberMeta[item.member];
            const segment = (
              <circle
                cx="90"
                cy="90"
                fill="none"
                key={item.member}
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
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Theo TV</p>
            <p className="mt-0.5 text-sm font-bold text-slate-950" title={currency(total)}>
              {compactCurrency(total)}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {data.map((item) => {
          const meta = memberMeta[item.member];
          return (
            <div key={item.member}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-1.5 font-medium text-slate-800">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: meta.chart }} />
                  <span className="truncate">
                    {meta.label} · {meta.role}
                  </span>
                </div>
                <div className="shrink-0 text-right">
                  <span className="font-semibold text-slate-900">{currency(item.amount)}</span>
                  <span className="ml-1.5 text-[11px] text-slate-500">
                    ({item.percent}% · {item.count})
                  </span>
                </div>
              </div>
              <Progress className="mt-1 h-1.5" color={meta.chart} value={item.percent} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function IncomeDonut({
  data,
  total,
  categoryMeta,
}: {
  data: Array<{ category: Category; amount: number }>;
  total: number;
  categoryMeta: Record<string, CategoryMeta>;
}) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="grid gap-3 sm:grid-cols-[136px_minmax(0,1fr)] sm:items-center">
      <div className="relative mx-auto h-[136px] w-[136px] shrink-0">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180">
          <circle cx="90" cy="90" fill="none" r={radius} stroke="#f1f5f9" strokeWidth="22" />
          {data.map((item) => {
            const length = total > 0 ? (item.amount / total) * circumference : 0;
            const meta = categoryMeta[item.category] ?? { id: item.category, label: item.category, ...fallbackCategoryMeta };
            const segment = (
              <circle
                cx="90"
                cy="90"
                fill="none"
                key={item.category}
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
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Tổng thu</p>
            <p className="mt-0.5 text-sm font-bold text-slate-950" title={currency(total)}>
              {compactCurrency(total)}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        {data.length === 0 ? (
          <p className="text-center text-xs text-slate-400 sm:text-left">Chưa có khoản thu trong năm.</p>
        ) : (
          data.map((item) => {
            const percent = total ? Math.round((item.amount / total) * 100) : 0;
            const meta = categoryMeta[item.category] ?? { id: item.category, label: item.category, ...fallbackCategoryMeta };
            return (
              <div key={item.category}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-1.5 font-medium text-slate-800">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: meta.chart }} />
                    <span className="truncate">{meta.label}</span>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-semibold text-slate-900">{currency(item.amount)}</span>
                    <span className="ml-1.5 text-[11px] text-slate-500">{percent}%</span>
                  </div>
                </div>
                <Progress className="mt-0.5 h-1.5" color={meta.chart} value={percent} />
              </div>
            );
          })
        )}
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
  const [sort, setSort] = useState<{ field: "date" | "amount"; direction: "asc" | "desc" }>({
    field: "amount",
    direction: "desc",
  });

  const availableYears = useMemo(() => {
    const y = parseInt(currentYear, 10);
    return [y - 2, y - 1, y, y + 1].map(String);
  }, [currentYear]);

  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      setIsLoading(true);
      setLoadError(false);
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
          const catData = await catRes.json();
          if (cancelled) return;
          if (catData.categories && catData.categories.length > 0) {
            setCategories(catData.categories);
          }
        }
      } catch {
        if (!cancelled) {
          setIncomes([]);
          setLoadError(true);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [year]);

  const categoryMeta = useMemo(
    () =>
      categories.reduce<Record<string, CategoryMeta>>((meta, category) => {
        meta[category.id] = category;
        return meta;
      }, {}),
    [categories],
  );

  const { totalIncome, averageIncome, highestMonth, monthlyData, categoryData, incomeByMember } = useMemo(() => {
    const totalIncome = incomes.reduce((sum, item) => sum + item.amount, 0);
    const averageIncome = Math.round(totalIncome / 12);

    const monthlyMap: Record<number, number> = {};
    for (let i = 1; i <= 12; i++) monthlyMap[i] = 0;

    const categoryMap: Record<string, number> = {};

    incomes.forEach((inc) => {
      const m = new Date(inc.date).getUTCMonth() + 1;
      if (m >= 1 && m <= 12) {
        monthlyMap[m] += inc.amount;
      }
      categoryMap[inc.category] = (categoryMap[inc.category] || 0) + inc.amount;
    });

    const monthlyData = Object.keys(monthlyMap)
      .map((k) => ({
        month: parseInt(k, 10),
        amount: monthlyMap[parseInt(k, 10)],
      }))
      .sort((a, b) => a.month - b.month);

    let highestMonth = { month: 1, amount: 0 };
    monthlyData.forEach((m) => {
      if (m.amount > highestMonth.amount) {
        highestMonth = m;
      }
    });

    const categoryData = Object.keys(categoryMap)
      .map((k) => ({
        category: k,
        amount: categoryMap[k],
      }))
      .sort((a, b) => b.amount - a.amount);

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
    return incomes
      .filter(
        (item) =>
          (monthFilter === "all" || Number(item.date.slice(5, 7)) === Number(monthFilter)) &&
          (memberFilter === "all" || item.member === memberFilter) &&
          (categoryFilter === "all" || item.category === categoryFilter) &&
          (!search ||
            item.note.toLocaleLowerCase("vi").includes(search) ||
            (categoryMeta[item.category]?.label ?? item.category).toLocaleLowerCase("vi").includes(search)),
      )
      .sort((a, b) => {
        const comparison = sort.field === "amount" ? a.amount - b.amount : a.date.localeCompare(b.date);
        return (sort.direction === "asc" ? comparison : -comparison) || b.id - a.id;
      });
  }, [categoryFilter, categoryMeta, incomes, memberFilter, monthFilter, query, sort]);

  const filteredTotal = useMemo(
    () => filteredIncomes.reduce((sum, item) => sum + item.amount, 0),
    [filteredIncomes],
  );

  function toggleSort(field: "date" | "amount") {
    setSort((current) => ({
      field,
      direction: current.field === field && current.direction === "desc" ? "asc" : "desc",
    }));
  }

  function handleYearChange(nextYear: string) {
    setYear(nextYear);
    setQuery("");
    setMonthFilter("all");
    setMemberFilter("all");
    setCategoryFilter("all");
  }

  const maxMonthAmount = Math.max(...monthlyData.map((d) => d.amount), 1);
  const ticks = useMemo(() => calculateTicks(maxMonthAmount, 4), [maxMonthAmount]);
  const chartMax = ticks[0];

  return (
    <div className="flex w-full flex-col gap-2.5 px-2.5 py-2 xl:h-[100dvh] xl:min-h-[720px]">
      {/* 1.1 Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">Báo cáo năm {year}</h1>
          <p className="text-xs text-slate-500">Tổng quan tình hình thu nhập cả năm</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600 sm:text-sm" htmlFor="year-select">
            Chọn năm
          </label>
          <select
            className="h-8 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-sm font-medium text-slate-950 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            id="year-select"
            onChange={(e) => handleYearChange(e.target.value)}
            value={year}
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 1.1 Compact 3 KPI Cards (~15% shorter & tighter) */}
      <div className="grid shrink-0 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
              <Icon className="h-4 w-4" name="banknote" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">Tổng thu nhập năm</p>
              <p className="truncate text-base font-bold leading-tight text-slate-950 sm:text-lg">
                {currency(totalIncome)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600">
              <Icon className="h-4 w-4" name="barChart" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">Trung bình tháng</p>
              <p className="truncate text-base font-bold leading-tight text-slate-950 sm:text-lg">
                {currency(averageIncome)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-600">
              <Icon className="h-4 w-4" name="sparkles" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">
                Tháng cao nhất {highestMonth.amount > 0 ? `(T${highestMonth.month})` : ""}
              </p>
              <p className="truncate text-base font-bold leading-tight text-slate-950 sm:text-lg">
                {currency(highestMonth.amount)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 1.2 Row 1: 50% / 50% equal height Donuts centered vertically */}
      <div className="grid shrink-0 grid-cols-1 items-stretch gap-2.5 lg:grid-cols-2">
        <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <h2 className="shrink-0 text-sm font-semibold text-slate-950">Thu nhập theo thành viên</h2>
          <div className="mt-2.5 flex flex-1 items-center">
            <div className="w-full">
              <MemberIncomeDonut data={incomeByMember} total={totalIncome} />
            </div>
          </div>
        </div>

        <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <h2 className="shrink-0 text-sm font-semibold text-slate-950">Cơ cấu theo danh mục</h2>
          <div className="mt-2.5 flex flex-1 items-center">
            <div className="w-full">
              <IncomeDonut categoryMeta={categoryMeta} data={categoryData} total={totalIncome} />
            </div>
          </div>
        </div>
      </div>

      {/* Row 2 expands with the available desktop height. */}
      <div className="grid grid-cols-1 items-stretch gap-2.5 xl:min-h-[340px] xl:flex-1 xl:grid-cols-12">
        {/* Left: 12-Month Bar Chart */}
        <div className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm xl:col-span-5 xl:min-h-0">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-950">Biểu đồ thu nhập 12 tháng</h2>
            <span className="text-[11px] font-medium text-slate-400">Đơn vị: VND</span>
          </div>

          <div className="mt-2 flex h-[220px] min-h-0 w-full gap-1.5 pt-5 xl:my-auto xl:h-auto xl:max-h-[320px] xl:flex-1">
            <div className="flex h-full w-10 shrink-0 flex-col justify-between pb-5 text-right text-[10px] font-medium text-slate-400">
              {ticks.map((tick, i) => (
                <span className="leading-none" key={i}>
                  {compactCurrency(tick)}
                </span>
              ))}
            </div>

            <div className="relative flex min-w-0 flex-1 items-end justify-between gap-1 pb-5">
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-5">
                {ticks.map((tick, i) => (
                  <div
                    className={cn(
                      "w-full border-t border-slate-200",
                      i === ticks.length - 1 ? "mb-px" : "border-dashed",
                    )}
                    key={i}
                  />
                ))}
              </div>

              {monthlyData.map((item) => {
                const heightPercent = chartMax > 0 ? (item.amount / chartMax) * 100 : 0;
                const tooltipPositionClass =
                  item.month <= 2
                    ? "left-0 translate-x-0"
                    : item.month >= 11
                      ? "right-0 left-auto translate-x-0"
                      : "left-1/2 -translate-x-1/2";

                return (
                  <div
                    aria-label={`Tháng ${item.month}: ${currency(item.amount)}`}
                    className="group relative z-10 flex h-full w-full flex-col items-center justify-end hover:z-30 focus-within:z-30"
                    key={item.month}
                    tabIndex={0}
                  >
                    <span className="mb-1 h-3 whitespace-nowrap text-[9px] font-semibold leading-none text-slate-500">
                      {chartAmount(item.amount)}
                    </span>

                    <div
                      className="relative w-full max-w-[26px] rounded-t bg-emerald-500 transition-all group-hover:bg-emerald-600"
                      style={{
                        height: `${Math.max(heightPercent, item.amount > 0 ? 2.5 : 0.8)}%`,
                      }}
                    >
                      <div
                        className={cn(
                          "pointer-events-none absolute -top-9 z-30 hidden whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg group-hover:block group-focus:block",
                          tooltipPositionClass,
                        )}
                      >
                        Tháng {item.month}: {currency(item.amount)}
                      </div>
                    </div>

                    <span className="mt-1 text-[10px] font-medium leading-none text-slate-500">
                      T{item.month}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Annual Income List with Fixed Toolbar & Internal Scroll */}
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-7 xl:min-h-0">
          <div className="shrink-0 border-b border-slate-100 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-950">Danh sách khoản thu trong năm</h2>
                <p className="text-xs text-slate-500">
                  {filteredIncomes.length} khoản · tổng{" "}
                  <span className="font-semibold text-emerald-700">{currency(filteredTotal)}</span>
                </p>
              </div>
              <button
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:pointer-events-none disabled:opacity-50"
                disabled={isLoading || loadError || filteredIncomes.length === 0}
                onClick={() =>
                  downloadIncomeCsv({
                    rows: filteredIncomes,
                    year,
                    monthFilter,
                    memberFilter,
                    categoryFilter,
                    categoryMeta,
                  })
                }
                type="button"
              >
                <Icon className="h-3.5 w-3.5" name="download" />
                Xuất Excel
              </button>
            </div>

            {/* Compact Filter Toolbar */}
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <div className="relative col-span-2 sm:col-span-1">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400">
                  <Icon className="h-3.5 w-3.5" name="search" />
                </span>
                <input
                  aria-label="Tìm ghi chú hoặc danh mục"
                  className={cn(filterControlClass(), "w-full pl-7")}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Tìm ghi chú, danh mục..."
                  type="search"
                  value={query}
                />
              </div>

              <select
                aria-label="Lọc theo tháng"
                className={cn(filterControlClass(), "w-full")}
                onChange={(event) => setMonthFilter(event.target.value)}
                value={monthFilter}
              >
                <option value="all">Tất cả tháng</option>
                {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
                  <option key={month} value={month}>
                    T{month}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc theo thành viên"
                className={cn(filterControlClass(), "w-full")}
                onChange={(event) => setMemberFilter(event.target.value)}
                value={memberFilter}
              >
                <option value="all">Tất cả TV</option>
                {familyMembers.map((member) => (
                  <option key={member} value={member}>
                    {memberMeta[member].label} - {memberMeta[member].role}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc theo danh mục"
                className={cn(filterControlClass(), "col-span-2 w-full sm:col-span-1")}
                onChange={(event) => setCategoryFilter(event.target.value)}
                value={categoryFilter}
              >
                <option value="all">Tất cả danh mục</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Desktop Scrollable Table (md+) */}
          <div className="hidden max-h-[28rem] min-h-0 flex-1 overflow-y-auto md:block xl:max-h-none">
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 shadow-sm">
                <tr>
                  <th
                    aria-sort={
                      sort.field === "date" ? (sort.direction === "asc" ? "ascending" : "descending") : "none"
                    }
                    className="w-24 px-3 py-2 font-semibold"
                  >
                    <button
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                      onClick={() => toggleSort("date")}
                      type="button"
                    >
                      Ngày {sort.field === "date" ? (sort.direction === "asc" ? "↑" : "↓") : "↕"}
                    </button>
                  </th>
                  <th className="w-28 px-2 py-2 font-semibold">Danh mục</th>
                  <th className="w-14 px-2 py-2 font-semibold">TV</th>
                  <th className="px-2 py-2 font-semibold">Ghi chú</th>
                  <th
                    aria-sort={
                      sort.field === "amount" ? (sort.direction === "asc" ? "ascending" : "descending") : "none"
                    }
                    className="w-28 px-3 py-2 text-right font-semibold"
                  >
                    <button
                      className="inline-flex items-center justify-end gap-1 hover:text-slate-900"
                      onClick={() => toggleSort("amount")}
                      type="button"
                    >
                      Số tiền {sort.field === "amount" ? (sort.direction === "asc" ? "↑" : "↓") : "↕"}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!isLoading &&
                  !loadError &&
                  filteredIncomes.map((inc) => {
                    const meta = categoryMeta[inc.category] ?? {
                      label: inc.category,
                      ...fallbackCategoryMeta,
                    };
                    const member = memberMeta[inc.member] ?? memberMeta.CK;
                    return (
                      <tr className="transition-colors hover:bg-emerald-50/40" key={inc.id}>
                        <td className="whitespace-nowrap px-3 py-1.5 font-medium text-slate-600">
                          {formatDisplayDate(inc.date)}
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={cn(
                                "grid h-5 w-5 shrink-0 place-items-center rounded ring-1 ring-inset",
                                meta.badge,
                              )}
                            >
                              <Icon className="h-3 w-3" name={meta.icon} />
                            </span>
                            <span className="truncate font-medium text-slate-800" title={meta.label}>
                              {meta.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-1.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset",
                              member.badge,
                            )}
                          >
                            {member.label}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-slate-600">
                          <div className="truncate" title={inc.note}>
                            {inc.note}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-right font-bold text-emerald-700">
                          +{currency(inc.amount)}
                        </td>
                      </tr>
                    );
                  })}

                {(isLoading || loadError || filteredIncomes.length === 0) && (
                  <tr>
                    <td className="px-3 py-8 text-center text-xs text-slate-500" colSpan={5}>
                      {isLoading
                        ? "Đang tải thu nhập..."
                        : loadError
                          ? "Không thể tải danh sách thu nhập."
                          : "Không tìm thấy khoản thu phù hợp."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List (< 768px) */}
          <div className="block space-y-2 p-3 md:hidden">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span>Sắp xếp theo:</span>
              <div className="flex items-center gap-1.5">
                <button
                  className={cn(
                    "rounded-md border px-2 py-1 text-xs font-medium transition",
                    sort.field === "amount"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-600",
                  )}
                  onClick={() => toggleSort("amount")}
                  type="button"
                >
                  Số tiền {sort.field === "amount" ? (sort.direction === "asc" ? "↑" : "↓") : ""}
                </button>
                <button
                  className={cn(
                    "rounded-md border px-2 py-1 text-xs font-medium transition",
                    sort.field === "date"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-600",
                  )}
                  onClick={() => toggleSort("date")}
                  type="button"
                >
                  Ngày {sort.field === "date" ? (sort.direction === "asc" ? "↑" : "↓") : ""}
                </button>
              </div>
            </div>

            {isLoading ? (
              <p className="py-6 text-center text-xs text-slate-500">Đang tải thu nhập...</p>
            ) : loadError ? (
              <p className="py-6 text-center text-xs text-rose-600">Không thể tải danh sách thu nhập.</p>
            ) : filteredIncomes.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">Không tìm thấy khoản thu phù hợp.</p>
            ) : (
              <div className="space-y-1.5">
                {filteredIncomes.map((inc) => {
                  const meta = categoryMeta[inc.category] ?? {
                    label: inc.category,
                    ...fallbackCategoryMeta,
                  };
                  const member = memberMeta[inc.member] ?? memberMeta.CK;
                  return (
                    <div
                      className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white p-2.5"
                      key={inc.id}
                    >
                      <span
                        className={cn(
                          "grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ring-inset",
                          meta.badge,
                        )}
                      >
                        <Icon className="h-4 w-4" name={meta.icon} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900" title={inc.note}>
                          {inc.note || meta.label}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          {meta.label} · {member.label} ({member.role}) · {formatDisplayDate(inc.date)}
                        </p>
                      </div>
                      <p className="shrink-0 text-xs font-bold text-emerald-700">+{currency(inc.amount)}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
