"use client";

import { useEffect, useMemo, useState } from "react";
import { vietnamCurrentMonth } from "@/lib/vietnam-date";
import { expenseCategoryKey, expenseCategoryLabel, expenseCategoryMatches } from "@/lib/expense-category-label";
import { formatDisplayDate } from "@/lib/display-date";
import { DEFAULT_ANNUAL_BUDGET, expenseSummary, money as currency, share, sum } from "@/lib/expense-plan";
import { Icon, IconName } from "./icons";
import { JarDonut, SixJarsWidget, type SixJarView } from "./six-jars-widget";

type Category = string;
type FamilyMember = "CK" | "VK" | "CON" | "GIA_DINH";
type CategoryMeta = {
  id: Category;
  label: string;
  icon: IconName;
  badge: string;
  chart: string;
};

type Expense = {
  id: number;
  amount: number;
  category: Category;
  member: FamilyMember;
  note: string;
  date: string;
  createdBy: string;
};

const fallbackCategoryMeta: Omit<CategoryMeta, "id" | "label"> = {
  icon: "banknote",
  badge: "bg-slate-100 text-slate-700 ring-slate-200",
  chart: "#64748b",
};

const familyMembers: FamilyMember[] = ["GIA_DINH", "CK", "VK", "CON"];

const memberMeta: Record<FamilyMember, { label: string; role: string; badge: string; dot: string }> = {
  CK: {
    label: "CK",
    role: "Chồng",
    badge: "bg-blue-50 text-blue-700 ring-blue-100",
    dot: "bg-blue-500",
  },
  VK: {
    label: "VK",
    role: "Vợ",
    badge: "bg-pink-50 text-pink-700 ring-pink-100",
    dot: "bg-pink-500",
  },
  CON: {
    label: "CON",
    role: "Con",
    badge: "bg-lime-50 text-lime-700 ring-lime-100",
    dot: "bg-lime-500",
  },
  GIA_DINH: {
    label: "Gia đình",
    role: "Gia đình",
    badge: "bg-orange-50 text-orange-700 ring-orange-100",
    dot: "bg-orange-500",
  },
};

const monthOptions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function inputClass() {
  return "h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100";
}

function creatorLabel(createdBy: string) {
  const normalized = (createdBy ?? "").trim().toLowerCase();
  if (normalized === "đặng văn quỳnh" || normalized === "dang van quynh") return "quynhdv";
  if (normalized === "nguyễn thu hương" || normalized === "nguyen thu huong") return "huongnt";
  return (createdBy ?? "").trim() || "—";
}

function compactCurrency(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    const v = abs / 1_000_000_000;
    return sign + (v >= 10 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, "")) + "B";
  }
  if (abs >= 1_000_000) {
    const v = abs / 1_000_000;
    return sign + (v >= 10 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, "")) + "M";
  }
  if (abs >= 1_000) return sign + (abs / 1_000).toFixed(0) + "K";
  return value.toString();
}

function calculateTicks(maxVal: number, tickCount = 4) {
  if (maxVal < 4) return [0, 5000000, 10000000, 15000000].reverse();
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


function MonthBarChart({ data, ticks, selected, onSelect }: {
  data: Array<{ month: number; amount: number }>;
  ticks: number[];
  selected: number | "all";
  onSelect: (month: number | "all") => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const month = hover ?? selected;
  return (
    <>
      <p className="my-3 h-5 text-xs text-slate-600">
        {month === "all" ? "Chọn một cột để lọc khoản chi theo tháng." :
          `Tháng ${month} · ${currency(data[month - 1].amount)}`}
      </p>
      <div className="flex h-[204px] gap-2 pb-6">
        <div className="flex w-9 shrink-0 flex-col justify-between text-right text-[10px] text-slate-500">
          {ticks.map(tick => <span key={tick}>{compactCurrency(tick)}</span>)}
        </div>
        <div className="relative my-1.5 flex min-w-0 flex-1">
          {ticks.map(tick => <div key={tick} className="pointer-events-none absolute inset-x-0 border-t border-dashed" style={{ bottom: tick / ticks[0] * 100 + "%" }} />)}
          {data.map(row => (
            <button key={row.month} type="button" aria-label={`Tháng ${row.month} · ${currency(row.amount)}`}
              aria-pressed={selected === row.month} onClick={() => onSelect(selected === row.month ? "all" : row.month)}
              onPointerEnter={e => { if (e.pointerType === "mouse") setHover(row.month); }} onPointerLeave={() => setHover(null)}
              className="group relative flex min-w-0 flex-1 flex-col items-center justify-end rounded-md hover:bg-rose-50 focus-visible:outline-rose-500 aria-pressed:bg-rose-50">
              <span className={cn("w-[70%] max-w-8 rounded-t bg-rose-500 transition-opacity group-hover:bg-rose-600",
                selected !== "all" && selected !== row.month && "opacity-40")}
                style={{ height: row.amount / ticks[0] * 100 + "%", minHeight: row.amount ? 2 : 0 }} />
              <span className="absolute top-full mt-1 text-[10px] font-semibold text-slate-500 group-aria-pressed:text-rose-700">T{row.month}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function ReportLoadingOverlay({ label }: { label: string }) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#fffaf3]/75 backdrop-blur-[2px]">
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-rose-100 border-t-rose-600" aria-hidden />
        <p className="text-sm font-medium text-slate-700">{label}</p>
      </div>
    </div>
  );
}

export function YearlyExpenseDashboard() {
  const currentYear = vietnamCurrentMonth().slice(0, 4);
  const [year, setYear] = useState(currentYear);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<CategoryMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [monthFilter, setMonthFilter] = useState<"all" | number>("all");
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [memberFilter, setMemberFilter] = useState<FamilyMember | "all">("all");
  const [creatorFilter, setCreatorFilter] = useState("");
  const [plan, setPlan] = useState<{ budget: number; jars: SixJarView[] }>({ budget: DEFAULT_ANNUAL_BUDGET, jars: [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [exportError, setExportError] = useState("");
  const [totalIncome, setTotalIncome] = useState(0);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const availableYears = useMemo(() => {
    const y = Number(currentYear);
    return [y - 2, y - 1, y, y + 1].map(String);
  }, [currentYear]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      setIsLoading(true);
      setError("");
      try {
        const [expenseData, categoryData, jarData, incomeData] = await Promise.all([
          "/api/expenses?year=" + year, "/api/categories?type=EXPENSE", "/api/jars?year=" + year, "/api/incomes?year=" + year,
        ].map(async path => {
          const res = await fetch(path, { signal }).catch(error => {
            if (path.startsWith("/api/incomes?") && !signal.aborted) return null;
            throw error;
          });
          if (path.startsWith("/api/incomes?") && !res?.ok) return { incomes: [] };
          if (!res?.ok) throw new Error("Không tải được báo cáo năm.");
          return res.json();
        }));
        if (signal.aborted) return;
        setExpenses(expenseData.expenses);
        setCategories(categoryData.categories.map((category: CategoryMeta) => ({
          ...category, label: expenseCategoryLabel(category.label),
          icon: expenseCategoryKey(category.label) === "cafe & ăn vặt" ? "coffee" : category.icon,
        })));
        setPlan({ budget: jarData.budget, jars: jarData.jars });
        setTotalIncome(incomeData.incomes.reduce((total: number, row: { amount: number }) => total + row.amount, 0));
        setHasLoaded(true);
      } catch {
        if (!signal.aborted) setError("Không tải được báo cáo. Vui lòng tải lại trang.");
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [year]);

  const categoryMeta = useMemo(() =>
    categories.reduce<Record<string, CategoryMeta>>((meta, category) => {
      meta[category.id] = category;
      return meta;
    }, {}),
    [categories]
  );

  const categoryOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const category of categories) options.set(expenseCategoryKey(category.label), expenseCategoryLabel(category.label));
    for (const expense of expenses) {
      const label = categoryMeta[expense.category]?.label ?? expense.category;
      const key = expenseCategoryKey(label);
      if (!options.has(key)) options.set(key, expenseCategoryLabel(label));
    }
    return Array.from(options, ([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label, "vi"));
  }, [categories, categoryMeta, expenses]);

  const creators = useMemo(
    () => Array.from(new Set(expenses.map((item) => creatorLabel(item.createdBy)))).sort((a, b) => a.localeCompare(b, "vi")),
    [expenses],
  );

  const filteredExpenses = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const monthNumber = monthFilter === "all" ? null : monthFilter;

    return expenses
      .filter((item) => monthNumber === null || Number(item.date.slice(5, 7)) === monthNumber)
      .filter((item) => expenseCategoryMatches(categoryFilter, categoryMeta[item.category]?.label ?? item.category))
      .filter((item) => memberFilter === "all" || item.member === memberFilter)
      .filter((item) => !creatorFilter || creatorLabel(item.createdBy) === creatorFilter)
      .filter((item) => {
        if (!normalizedQuery) {
          return true;
        }

        const meta = categoryMeta[item.category] ?? { label: item.category, ...fallbackCategoryMeta };
        const member = memberMeta[item.member] ?? memberMeta.GIA_DINH;

        return (
          item.note.toLowerCase().includes(normalizedQuery) ||
          meta.label.toLowerCase().includes(normalizedQuery) ||
          member.label.toLowerCase().includes(normalizedQuery) ||
          member.role.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => {
        if (b.amount !== a.amount) {
          return b.amount - a.amount;
        }
        const dateCmp = b.date.localeCompare(a.date);
        if (dateCmp !== 0) {
          return dateCmp;
        }
        return b.id - a.id;
      });
  }, [categoryFilter, categoryMeta, creatorFilter, expenses, memberFilter, monthFilter, query]);

  const filteredTotal = useMemo(
    () => filteredExpenses.reduce((sum, item) => sum + item.amount, 0),
    [filteredExpenses],
  );

  const filteredExpenseIds = useMemo(() => filteredExpenses.map((item) => item.id), [filteredExpenses]);

  const allVisibleSelected =
    filteredExpenseIds.length > 0 && filteredExpenseIds.every((id) => selectedIds.includes(id));

  const someVisibleSelected =
    filteredExpenseIds.some((id) => selectedIds.includes(id)) && !allVisibleSelected;

  const selectedExpenses = useMemo(
    () => filteredExpenses.filter((item) => selectedIds.includes(item.id)),
    [filteredExpenses, selectedIds],
  );

  const selectedTotal = useMemo(
    () => selectedExpenses.reduce((sum, item) => sum + item.amount, 0),
    [selectedExpenses],
  );

  useEffect(() => {
    setSelectedIds((current) => {
      const next = current.filter((id) => filteredExpenseIds.includes(id));
      return next.length === current.length ? current : next;
    });
  }, [filteredExpenseIds]);

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds((current) => current.filter((id) => !filteredExpenseIds.includes(id)));
      return;
    }
    setSelectedIds((current) => Array.from(new Set([...current, ...filteredExpenseIds])));
  }

  function toggleSelectExpense(id: number) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((itemId) => itemId !== id) : [...current, id],
    );
  }

  const categoryData = useMemo(() => {
    const categoryMap = new Map<string, { label: string; chart: string; amount: number }>();

    filteredExpenses.forEach(exp => {
      const meta = categoryMeta[exp.category];
      const label = expenseCategoryLabel(meta?.label ?? exp.category);
      const key = expenseCategoryKey(label);
      const existing = categoryMap.get(key);
      if (existing) existing.amount += exp.amount;
      else categoryMap.set(key, { label, chart: meta?.chart ?? fallbackCategoryMeta.chart, amount: exp.amount });
    });

    return Array.from(categoryMap, ([key, item]) => ({ key, ...item })).sort((a, b) => b.amount - a.amount);
  }, [filteredExpenses, categoryMeta]);

  function handleYearChange(nextYear: string) {
    setHasLoaded(false);
    setExportError("");
    setYear(nextYear);
    setQuery("");
    setMonthFilter("all");
    setCategoryFilter("all");
    setMemberFilter("all");
    setCreatorFilter("");
    setSelectedIds([]);
  }

  async function handleExportExcel() {
    const rows = selectedExpenses.length ? selectedExpenses : filteredExpenses;
    if (isLoading || !rows.length) return;
    setExportError("");
    try {
      const { exportExpenses } = await import("./expense-export");
      exportExpenses(year, rows.map(row => [
        formatDisplayDate(row.date), categoryMeta[row.category]?.label ?? row.category,
        memberMeta[row.member].role, row.note, row.amount, creatorLabel(row.createdBy),
      ]));
    } catch {
      setExportError("Không tạo được tệp Excel. Vui lòng thử lại.");
    }
  }

  const { monthlyData, totalExpense, averageExpense, activeMonths } = useMemo(() => expenseSummary(expenses), [expenses]);
  const ticks = calculateTicks(Math.max(...monthlyData.map(row => row.amount)));
  const totalJarLimit = sum(plan.jars.map(jar => jar.limitAmount));
  const remaining = totalJarLimit - totalExpense;
  const kpis = [
    ["Tổng chi tiêu năm", currency(totalExpense), expenses.length + " khoản chi", "text-rose-700"],
    ["Trung bình tháng", currency(averageExpense), activeMonths + " tháng phát sinh", "text-blue-700"],
    ["Tổng thu nhập năm", currency(totalIncome || DEFAULT_ANNUAL_BUDGET), totalIncome ? "Theo thu nhập đã ghi" : "Dự kiến", "text-emerald-700"],
    ["Tỷ lệ tiết kiệm", totalJarLimit ? share(remaining, totalJarLimit).toLocaleString("vi-VN") + "%" : "—",
      "Tổng hạn mức " + currency(totalJarLimit), remaining < 0 ? "text-rose-700" : "text-emerald-700"],
  ];
  return (
    <div className="flex w-full flex-col gap-3 px-2.5 py-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">Báo cáo năm {year}</h1>
          <p className="text-sm text-slate-500">Tổng quan tình hình chi tiêu cả năm</p>
        </div>
        <div className="flex items-center gap-3">
          <label htmlFor="year-select" className="text-sm font-medium text-slate-700">Chọn năm</label>
          <select
            id="year-select" disabled={saving}
            value={year}
            onChange={(e) => handleYearChange(e.target.value)}
            className="h-10 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 outline-none transition focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
          >
            {availableYears.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="relative min-h-[28rem]">
        {error && <p role="alert" className="text-rose-700">{error}</p>}
        {isLoading ? <ReportLoadingOverlay label={`Đang tải báo cáo năm ${year}...`} /> : null}
        {!hasLoaded ? <div className="min-h-[28rem]" /> : null}
        {hasLoaded ? (
      <div className={cn("flex flex-col gap-3 transition-opacity duration-300", isLoading && "pointer-events-none select-none opacity-40")}>
      <section className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
        {kpis.map(([label, value, hint, color]) => (
          <article key={label} className="min-w-0 rounded-xl border bg-white p-3 shadow-sm">
            <p className="text-xs font-medium text-slate-600">{label}</p>
            <p className={cn("my-1 break-words text-base font-bold tabular-nums xl:text-xl", color)}>{value}</p>
            <p className="text-xs text-slate-500">{hint}</p>
          </article>
        ))}
      </section>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <section className="min-w-0 rounded-2xl border bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h2 className="font-semibold">Biểu đồ chi tiêu 12 tháng</h2>
            {monthFilter !== "all" && <button type="button" className="text-xs font-semibold text-rose-700" onClick={() => setMonthFilter("all")}>Xem cả năm</button>}
          </div>
          <MonthBarChart data={monthlyData} ticks={ticks} selected={monthFilter} onSelect={setMonthFilter} />
        </section>
        <JarDonut {...plan} />
      </div>
      <SixJarsWidget key={year} year={year} plan={plan} categories={categories} expenses={expenses} onChange={setPlan} onSaving={setSaving} />

      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-slate-950">Top khoản chi lớn nhất</h2>
              <p className="mt-1 text-sm text-slate-500">
                {`${filteredExpenses.length} khoản${filteredExpenses.length > 0 ? ` · tổng ${currency(filteredTotal)}` : ""}`}
              </p>
            </div>
            <button
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 outline-none transition hover:bg-slate-50 focus:border-rose-500 focus:ring-2 focus:ring-rose-100 disabled:pointer-events-none disabled:opacity-60 sm:w-auto"
              disabled={isLoading || filteredExpenses.length === 0}
              onClick={handleExportExcel}
              type="button"
            >
              <Icon className="h-4 w-4" name="download" />
              Xuất Excel
            </button>
          </div>

          {exportError && <p role="alert" className="text-xs text-rose-700">{exportError}</p>}
          <div className="flex min-w-0 gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-md:[&>select]:w-auto max-md:[&>select]:shrink-0 md:grid md:grid-cols-3 2xl:grid-cols-[1.3fr_repeat(4,1fr)]">
            <div className="relative min-w-[175px] flex-1 md:col-span-2 md:min-w-0 2xl:col-auto">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                <Icon className="h-4 w-4" name="search" />
              </span>
              <input
                aria-label="Tìm khoản chi"
                className={cn(inputClass(), "w-full pl-9")}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Tìm ghi chú, danh mục..."
                type="search"
                value={query}
              />
            </div>
            <select
              aria-label="Lọc theo tháng"
              className={cn(inputClass(), "min-w-0 w-full")}
              onChange={(event) =>
                setMonthFilter(event.target.value === "all" ? "all" : Number(event.target.value))
              }
              value={monthFilter}
            >
              <option value="all">Tất cả tháng</option>
              {monthOptions.map((month) => (
                <option key={month} value={month}>
                  Tháng {month}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc theo danh mục"
              className={cn(inputClass(), "min-w-0 w-full")}
              onChange={(event) => setCategoryFilter(event.target.value as Category | "all")}
              value={categoryFilter}
            >
              <option value="all">Tất cả danh mục</option>
              {categoryOptions.map((category) => (
                <option key={category.key} value={category.key}>
                  {category.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc theo người chi"
              className={cn(inputClass(), "min-w-0 w-full")}
              onChange={(event) => setMemberFilter(event.target.value as FamilyMember | "all")}
              value={memberFilter}
            >
              <option value="all">Tất cả người chi</option>
              {familyMembers.filter(member => member !== "CON" || expenses.some(row => row.member === "CON")).map((member) => (
                <option key={member} value={member}>
                  {memberMeta[member].role}
                </option>
              ))}
            </select>
            <select aria-label="Lọc theo người tạo" className={cn(inputClass(), "min-w-0 w-full")} onChange={(event) => setCreatorFilter(event.target.value)} value={creatorFilter}>
              <option value="">Tất cả người tạo</option>
              {creators.map((creator) => <option key={creator} value={creator}>{creator}</option>)}
            </select>
          </div>

            {selectedExpenses.length > 0 ? (
              <div className="flex flex-col gap-1 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-medium text-rose-950">
                  Đã chọn <span className="font-bold">{selectedExpenses.length}</span> giao dịch
                </p>
                <p className="text-sm font-bold text-rose-900">
                  Tổng: {currency(selectedTotal)}
                </p>
              </div>
            ) : null}
        </div>

        <div className="max-h-[420px] overflow-x-auto overflow-y-auto [scrollbar-width:thin]">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 shadow-sm">
              <tr>
                <th className="w-12 px-4 py-3">
                  <input
                    aria-label="Chọn tất cả"
                    checked={allVisibleSelected}
                    className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                    disabled={filteredExpenseIds.length === 0}
                    onChange={toggleSelectAllVisible}
                    ref={(input) => {
                      if (input) {
                        input.indeterminate = someVisibleSelected;
                      }
                    }}
                    type="checkbox"
                  />
                </th>
                <th className="w-[110px] whitespace-nowrap px-3 py-3 font-semibold">Ngày</th>
                <th className="px-3 py-3 font-semibold">Danh mục</th>
                <th className="px-3 py-3 font-semibold">Người chi</th>
                <th className="max-w-[200px] px-3 py-3 font-semibold">Ghi chú</th>
                <th className="min-w-[110px] whitespace-nowrap px-3 py-3 text-right font-semibold">Số tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExpenses.map((exp) => {
                    const meta = categoryMeta[exp.category] ?? { label: exp.category, ...fallbackCategoryMeta };
                    const member = memberMeta[exp.member] ?? memberMeta.GIA_DINH;
                    const isSelected = selectedIds.includes(exp.id);
                    return (
                      <tr
                        key={exp.id}
                        className={cn(
                          "bg-white transition-colors hover:bg-slate-50/50",
                          isSelected && "bg-rose-50/60",
                        )}
                      >
                        <td className="w-12 px-4 py-2">
                          <input
                            aria-label={`Chọn chi tiêu ${exp.id}`}
                            checked={isSelected}
                            className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                            onChange={() => toggleSelectExpense(exp.id)}
                            type="checkbox"
                          />
                        </td>
                        <td className="w-[110px] whitespace-nowrap px-3 py-2 text-slate-500">
                          {formatDisplayDate(exp.date)}
                        </td>
                        <td className="px-3 py-2">
                          <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold ring-1 ring-inset", meta.badge)}>
                              <Icon className="h-3.5 w-3.5" name={meta.icon} />{meta.label}
                            </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", member.badge)}>
                            <span className={cn("h-2 w-2 rounded-full", member.dot)} />
                            {member.role}
                          </span>
                        </td>
                        <td className="max-w-[200px] overflow-hidden truncate text-ellipsis whitespace-nowrap px-3 py-2 text-slate-600" title={exp.note}>
                          {exp.note}
                        </td>
                        <td className="min-w-[110px] whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums text-slate-900">
                          {currency(exp.amount)}
                        </td>
                      </tr>
                    );
                  })}
              {!isLoading && expenses.length === 0 ? (
                <tr>
                  <td className="px-3 py-10 text-center text-slate-500" colSpan={6}>
                    Không có dữ liệu
                  </td>
                </tr>
              ) : null}
              {!isLoading && expenses.length > 0 && filteredExpenses.length === 0 ? (
                <tr>
                  <td className="px-3 py-10 text-center text-slate-500" colSpan={6}>
                    Không tìm thấy chi tiêu phù hợp.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

        <div className="w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-slate-950">Cơ cấu chi tiêu</h2>
            <span className="text-sm font-semibold text-slate-600" title={currency(filteredTotal)}>Tổng chi: {currency(filteredTotal)}</span>
          </div>
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-1">
            {!categoryData.length && <p className="text-sm text-slate-500">Chưa có khoản chi phù hợp.</p>}
            {categoryData.map((item) => {
              const percent = filteredTotal > 0 ? (item.amount / filteredTotal) * 100 : 0;
              return (
                <div className="min-w-0" key={item.key}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-700" title={item.label}>{item.label}</span>
                    <span className="shrink-0 font-semibold text-slate-900" title={currency(item.amount)}>{currency(item.amount)} · {percent.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full" style={{ width: `${percent}%`, backgroundColor: item.chart }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      </div>
        ) : null}
      </div>

    </div>
  );
}
