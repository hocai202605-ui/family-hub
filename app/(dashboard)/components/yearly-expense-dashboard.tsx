"use client";

import { useEffect, useMemo, useState } from "react";
import { vietnamCurrentMonth } from "@/lib/vietnam-date";
import { expenseCategoryKey, expenseCategoryLabel, expenseCategoryMatches } from "@/lib/expense-category-label";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/display-date";
import { Icon, IconName } from "./icons";
import { SixJarsWidget, type SixJarView } from "./six-jars-widget";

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

const defaultCategories: CategoryMeta[] = [
  { id: "Food", label: "Ăn uống", icon: "utensils", badge: "bg-emerald-50 text-emerald-700 ring-emerald-100", chart: "#10b981" },
  { id: "Utilities", label: "Điện nước", icon: "home", badge: "bg-sky-50 text-sky-700 ring-sky-100", chart: "#0ea5e9" },
  { id: "Transport", label: "Di chuyển", icon: "trendingUp", badge: "bg-amber-50 text-amber-700 ring-amber-100", chart: "#f59e0b" },
  { id: "Shopping", label: "Mua sắm", icon: "wallet", badge: "bg-rose-50 text-rose-700 ring-rose-100", chart: "#f43f5e" },
  { id: "Entertainment", label: "Giải trí", icon: "sparkles", badge: "bg-violet-50 text-violet-700 ring-violet-100", chart: "#8b5cf6" },
  { id: "Others", label: "Khác", icon: "banknote", badge: "bg-slate-100 text-slate-700 ring-slate-200", chart: "#64748b" },
];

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

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function xmlText(value: string) {
  return escapeXml(value.replace(/\r?\n/g, " ").trim());
}

function memberExportLabel(member: FamilyMember) {
  const meta = memberMeta[member] ?? memberMeta.GIA_DINH;
  return meta.label === meta.role ? meta.label : `${meta.label} - ${meta.role}`;
}

function creatorLabel(createdBy: string) {
  const normalized = createdBy.trim().toLowerCase();
  if (normalized === "đặng văn quỳnh" || normalized === "dang van quynh") return "quynhdv";
  if (normalized === "nguyễn thu hương" || normalized === "nguyen thu huong") return "huongnt";
  return createdBy.trim() || "—";
}

function stringCell(value: string, styleId?: string) {
  const style = styleId ? ` ss:StyleID="${styleId}"` : "";
  return `<Cell${style}><Data ss:Type="String">${xmlText(value)}</Data></Cell>`;
}

function numberCell(value: number, styleId?: string) {
  const style = styleId ? ` ss:StyleID="${styleId}"` : "";
  return `<Cell${style}><Data ss:Type="Number">${value}</Data></Cell>`;
}

function downloadFilteredExpensesExcel(params: {
  year: string;
  monthFilter: "all" | number;
  categoryLabel: string | null;
  memberLabel: string | null;
  creatorLabel: string | null;
  query: string;
  rows: Array<{ date: string; categoryLabel: string; member: FamilyMember; creator: string; note: string; amount: number }>;
  total: number;
}) {
  const filterParts = [
    `Năm ${params.year}`,
    params.monthFilter === "all" ? "Tất cả tháng" : `Tháng ${params.monthFilter}`,
    params.categoryLabel ? `Danh mục: ${params.categoryLabel}` : "Tất cả danh mục",
    params.memberLabel ? `Người chi: ${params.memberLabel}` : "Tất cả người chi",
    params.creatorLabel ? `Người tạo: ${params.creatorLabel}` : "Tất cả người tạo",
  ];
  if (params.query.trim()) {
    filterParts.push(`Tìm: ${params.query.trim()}`);
  }

  const headerRow = ["Ngày", "Danh mục", "Người chi", "Người tạo", "Ghi chú", "Số tiền"]
    .map((label) => stringCell(label, "header"))
    .join("");

  const dataRows = params.rows
    .map(
      (row) =>
        `<Row>${stringCell(formatExpenseDateTimeLabel(row.date))}${stringCell(row.categoryLabel)}${stringCell(memberExportLabel(row.member))}${stringCell(row.creator)}${stringCell(row.note)}${numberCell(row.amount, "vnd")}</Row>`,
    )
    .join("");

  const totalRow = `<Row>${stringCell("Tổng", "header")}${stringCell("")}${stringCell("")}${stringCell("")}${stringCell("")}${numberCell(params.total, "vnd")}</Row>`;

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="header"><Font ss:Bold="1"/></Style>
  <Style ss:ID="vnd"><NumberFormat ss:Format="#,##0"/></Style>
 </Styles>
 <Worksheet ss:Name="Khoan chi">
  <Table>
   <Row>${stringCell(`Báo cáo chi tiêu năm ${params.year}`, "header")}</Row>
   <Row>${stringCell(filterParts.join(" · "))}</Row>
   <Row></Row>
   <Row>${headerRow}</Row>
   ${dataRows}
   ${totalRow}
  </Table>
 </Worksheet>
</Workbook>`;

  const monthPart = params.monthFilter === "all" ? "" : `-thang-${params.monthFilter}`;
  const blob = new Blob(["\uFEFF", xml], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `chi-tieu-${params.year}${monthPart}.xls`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function formatExpenseDateTimeLabel(date: string) {
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(date)
    ? date.slice(0, 16)
    : `${date.slice(0, 10)}T00:00`;
  return formatDisplayDateTime(normalized);
}

function formatExpenseDateLabel(date: string) {
  return formatDisplayDate(date);
}

function currency(value: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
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


function MonthBarChart({
  data,
  ticks,
  chartMax,
}: {
  data: Array<{ month: number; amount: number }>;
  ticks: number[];
  chartMax: number;
}) {
  return (
    <div className="flex h-[240px] w-full gap-2">
      <div className="flex h-full w-10 shrink-0 flex-col justify-between pb-6 text-right text-[10px] font-medium text-slate-400">
        {ticks.map((tick, index) => (
          <span key={tick} className={cn("leading-none", index === 0 ? "mt-1" : "")}>
            {compactCurrency(tick)}
          </span>
        ))}
      </div>
      <div className="relative flex min-w-0 flex-1 items-end justify-between gap-1 pb-6">
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between pb-6">
          {ticks.map((tick, index) => (
            <div
              key={tick}
              className={cn(
                "w-full border-t border-slate-200",
                index === ticks.length - 1 ? "mb-px" : "mt-1.5 border-dashed",
              )}
            />
          ))}
        </div>
        {data.map((item) => {
          const heightPercent = chartMax > 0 ? (item.amount / chartMax) * 100 : 0;
          return (
            <div key={item.month} className="group relative z-10 flex h-full w-full flex-col items-center justify-end hover:z-30 focus-within:z-30" tabIndex={0} aria-label={`Tháng ${item.month}: ${currency(item.amount)}`}>
              <span className="mb-1 whitespace-nowrap text-[9px] font-semibold text-slate-500">
                {chartAmount(item.amount)}
              </span>
              <div
                className="w-full max-w-[24px] rounded-t bg-rose-500 transition-all group-hover:bg-rose-600"
                style={{
                  height: `${Math.max(heightPercent, item.amount > 0 ? 2 : 0.5)}%`,
                  borderRadius: "4px 4px 0 0",
                }}
              >
                <div className="pointer-events-none absolute -top-10 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white shadow-md group-hover:block group-focus:block">
                  Tháng {item.month}: {currency(item.amount)}
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800" />
                </div>
              </div>
              <span className="mt-1 text-[10px] font-medium text-slate-500">T{item.month}</span>
            </div>
          );
        })}
      </div>
    </div>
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
  const currentYear = new Date().getFullYear().toString();
  const [year, setYear] = useState(currentYear);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<CategoryMeta[]>(defaultCategories);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [monthFilter, setMonthFilter] = useState<"all" | number>("all");
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [memberFilter, setMemberFilter] = useState<FamilyMember | "all">("all");
  const [creatorFilter, setCreatorFilter] = useState("");
  const [jars, setJars] = useState<SixJarView[]>([]);
  const [unassignedCategoryIds, setUnassignedCategoryIds] = useState<string[]>([]);
  const [totalIncome, setTotalIncome] = useState(0);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const availableYears = useMemo(() => {
    const y = parseInt(currentYear);
    return [y - 2, y - 1, y, y + 1].map(String);
  }, [currentYear]);

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [expenseRes, catRes, jarRes, incomeRes] = await Promise.all([
          fetch(`/api/expenses?year=${year}`),
          fetch("/api/categories?type=EXPENSE"),
          fetch(`/api/jars?year=${year}`),
          fetch(`/api/incomes?year=${year}`),
        ]);
        if (cancelled) {
          return;
        }

        if (expenseRes.ok) {
          const data = await expenseRes.json();
          setExpenses(data.expenses || []);
        } else {
          setExpenses([]);
        }
        if (catRes.ok) {
          const data = await catRes.json();
          if (data.categories && data.categories.length > 0) {
            setCategories((data.categories as CategoryMeta[]).map((category) => ({ ...category, label: expenseCategoryLabel(category.label), icon: expenseCategoryKey(category.label) === "cafe & ăn vặt" ? "coffee" : category.icon })));
          }
        }
        if (jarRes.ok) {
          const data = await jarRes.json();
          setJars(data.jars || []);
          setUnassignedCategoryIds(data.unassignedCategoryIds || []);
        } else {
          setJars([]);
          setUnassignedCategoryIds([]);
        }
        if (incomeRes.ok) {
          const data = await incomeRes.json();
          const incomes = Array.isArray(data.incomes) ? data.incomes : [];
          setTotalIncome(incomes.reduce((sum: number, item: { amount?: number }) => sum + (item.amount || 0), 0));
        } else {
          setTotalIncome(0);
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to fetch data", err);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
          setHasLoaded(true);
        }
      }
    };
    fetchData();
    return () => {
      cancelled = true;
    };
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

  const elapsedMonths = useMemo(() => {
    const current = vietnamCurrentMonth();
    const currentY = current.slice(0, 4);
    const currentM = Number(current.slice(5, 7));
    if (year < currentY) return 12;
    if (year > currentY) return 1;
    return Math.min(Math.max(currentM, 1), 12);
  }, [year]);

  const { totalExpense, averageExpense, monthlyData, categoryData } = useMemo(() => {
    const totalExpense = expenses.reduce((sum, item) => sum + item.amount, 0);
    const averageExpense = Math.round(totalExpense / elapsedMonths);
    
    const monthlyMap: Record<number, number> = {};
    for (let i = 1; i <= 12; i++) monthlyMap[i] = 0;
    
    const categoryMap = new Map<string, { label: string; chart: string; amount: number }>();

    expenses.forEach(exp => {
      const m = Number(exp.date.slice(5, 7)); // YYYY-MM-DDTHH:mm → month 1-12
      if (m >= 1 && m <= 12) {
        monthlyMap[m] += exp.amount;
      }
      const meta = categoryMeta[exp.category];
      const label = expenseCategoryLabel(meta?.label ?? exp.category);
      const key = expenseCategoryKey(label);
      const existing = categoryMap.get(key);
      if (existing) existing.amount += exp.amount;
      else categoryMap.set(key, { label, chart: meta?.chart ?? fallbackCategoryMeta.chart, amount: exp.amount });
    });

    const monthlyData = Object.keys(monthlyMap).map(k => ({
      month: parseInt(k),
      amount: monthlyMap[parseInt(k)]
    })).sort((a, b) => a.month - b.month);

    const categoryData = Array.from(categoryMap, ([key, item]) => ({ key, ...item })).sort((a, b) => b.amount - a.amount);

    return { totalExpense, averageExpense, monthlyData, categoryData };
  }, [categoryMeta, elapsedMonths, expenses]);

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

  const totalJarLimit = useMemo(
    () => jars.reduce((sum, jar) => sum + jar.limitAmount, 0),
    [jars],
  );
  const savingsRemaining = totalJarLimit - totalExpense;
  const savingsPercent = totalJarLimit > 0 ? Math.round((savingsRemaining / totalJarLimit) * 100) : 0;

  async function reloadJars() {
    const jarRes = await fetch(`/api/jars?year=${year}`);
    if (!jarRes.ok) {
      return;
    }
    const data = await jarRes.json();
    setJars(data.jars || []);
    setUnassignedCategoryIds(data.unassignedCategoryIds || []);
  }

  function handleYearChange(nextYear: string) {
    setYear(nextYear);
    setQuery("");
    setMonthFilter("all");
    setCategoryFilter("all");
    setMemberFilter("all");
    setCreatorFilter("");
    setSelectedIds([]);
  }

  function handleExportExcel() {
    const rowsToExport = selectedExpenses.length > 0 ? selectedExpenses : filteredExpenses;
    if (isLoading || rowsToExport.length === 0) {
      return;
    }

    const selectedCategory = categoryFilter === "all" ? null : categoryOptions.find((category) => category.key === categoryFilter);

    downloadFilteredExpensesExcel({
      year,
      monthFilter,
      categoryLabel: selectedCategory?.label ?? (categoryFilter === "all" ? null : categoryFilter),
      memberLabel: memberFilter === "all" ? null : memberExportLabel(memberFilter),
      creatorLabel: creatorFilter || null,
      query,
      rows: rowsToExport.map((item) => ({
        date: item.date,
        categoryLabel: (categoryMeta[item.category] ?? { label: item.category }).label,
        member: item.member,
        creator: creatorLabel(item.createdBy),
        note: item.note,
        amount: item.amount,
      })),
      total: selectedExpenses.length > 0 ? selectedTotal : filteredTotal,
    });
  }

  const maxMonthAmount = Math.max(...monthlyData.map(d => d.amount), 1);
  const ticks = useMemo(() => calculateTicks(maxMonthAmount, 4), [maxMonthAmount]);
  const chartMax = ticks[0];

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
            id="year-select"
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
        {isLoading ? <ReportLoadingOverlay label={`Đang tải báo cáo năm ${year}...`} /> : null}
        {!hasLoaded ? <div className="min-h-[28rem]" /> : null}
        {hasLoaded ? (
      <div className={cn("flex flex-col gap-3 transition-opacity duration-300", isLoading && "pointer-events-none select-none opacity-40")}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-rose-50 text-rose-600">
              <Icon className="h-5 w-5" name="banknote" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Tổng chi tiêu năm</p>
              <p className="text-xl font-bold text-slate-950">{currency(totalExpense)}</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-50 text-blue-600">
              <Icon className="h-5 w-5" name="barChart" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Trung bình tháng</p>
              <p className="text-xl font-bold text-slate-950">{currency(averageExpense)}</p>
              <p className="text-xs text-slate-500">Tổng chi ÷ {elapsedMonths} tháng</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
              <Icon className="h-5 w-5" name="briefcase" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Tổng thu nhập năm</p>
              <p className="text-xl font-bold text-slate-950">{currency(totalIncome)}</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className={cn(
              "grid h-10 w-10 place-items-center rounded-lg",
              savingsRemaining < 0 ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600",
            )}>
              <Icon className="h-5 w-5" name="piggyBank" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Tỷ lệ tiết kiệm</p>
              <p className="text-xl font-bold text-slate-950">{totalJarLimit > 0 ? `${savingsPercent}%` : "—"}</p>
              <p className="text-xs text-slate-500">
                {totalJarLimit > 0
                  ? savingsRemaining < 0
                    ? `Vượt ${currency(Math.abs(savingsRemaining))}`
                    : `Ngân sách ${currency(totalJarLimit)}`
                  : "Chưa có hạn mức lọ"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-2">
        <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="font-semibold text-slate-950">Biểu đồ chi tiêu 12 tháng</h2>
          <div className="mt-3">
            <MonthBarChart chartMax={chartMax} data={monthlyData} ticks={ticks} />
          </div>
        </div>

        <div className="h-full">
          <SixJarsWidget
            categories={categories.map((category) => ({ id: category.id, label: category.label }))}
            jars={jars}
            onSaved={reloadJars}
            unassignedCategoryIds={unassignedCategoryIds}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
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

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,1fr))]">
            <div className="relative min-w-0">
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
              {familyMembers.map((member) => (
                <option key={member} value={member}>
                  {memberMeta[member].label} - {memberMeta[member].role}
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

        <div className="space-y-2 p-3 md:hidden">
          <label className="flex items-center gap-2 text-xs text-slate-600"><input checked={allVisibleSelected} disabled={!filteredExpenseIds.length} onChange={toggleSelectAllVisible} ref={(input) => { if (input) input.indeterminate = someVisibleSelected; }} type="checkbox" />Chọn tất cả</label>
          {filteredExpenses.map((expense) => {
            const meta = categoryMeta[expense.category] ?? { label: expense.category, ...fallbackCategoryMeta };
            const member = memberMeta[expense.member] ?? memberMeta.GIA_DINH;
            return <div className="flex items-center gap-2 rounded-lg border border-slate-200 p-2" key={expense.id}>
              <input aria-label={`Chọn chi tiêu ${expense.id}`} checked={selectedIds.includes(expense.id)} onChange={() => toggleSelectExpense(expense.id)} type="checkbox" />
              <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-md", meta.badge)}><Icon className="h-4 w-4" name={meta.icon} /></span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900" title={expense.note}>{expense.note || meta.label}</p><p className="truncate text-xs text-slate-500">{meta.label} · {member.label} · {formatExpenseDateLabel(expense.date)}</p></div>
              <div className="shrink-0 text-right"><p className="text-sm font-bold text-slate-900">{currency(expense.amount)}</p><p className="text-xs text-slate-500">{creatorLabel(expense.createdBy)}</p></div>
            </div>;
          })}
          {!isLoading && filteredExpenses.length === 0 && <p className="py-4 text-center text-sm text-slate-500">Không tìm thấy chi tiêu phù hợp.</p>}
        </div>
        <div className="hidden max-h-[28rem] overflow-auto md:block">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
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
                <th className="w-[110px] whitespace-nowrap px-5 py-3 font-semibold">Ngày</th>
                <th className="px-5 py-3 font-semibold">Danh mục</th>
                <th className="px-5 py-3 font-semibold">Người</th>
                <th className="max-w-[200px] px-5 py-3 font-semibold">Ghi chú</th>
                <th className="min-w-[110px] whitespace-nowrap px-5 py-3 text-right font-semibold">Số tiền</th>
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
                        <td className="w-[110px] whitespace-nowrap px-5 py-2 text-slate-500">
                          {formatExpenseDateLabel(exp.date)}
                        </td>
                        <td className="px-5 py-2">
                          <div className="flex items-center gap-2">
                            <span className={cn("grid h-6 w-6 place-items-center rounded-md ring-1 ring-inset", meta.badge)}>
                              <Icon className="h-3.5 w-3.5" name={meta.icon} />
                            </span>
                            <span className="font-medium text-slate-900">{meta.label}</span>
                          </div>
                        </td>
                        <td className="px-5 py-2">
                          <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", member.badge)}>
                            <span className={cn("h-2 w-2 rounded-full", member.dot)} />
                            {member.label}
                          </span>
                        </td>
                        <td className="max-w-[200px] overflow-hidden truncate text-ellipsis whitespace-nowrap px-5 py-2 text-slate-600" title={exp.note}>
                          {exp.note}
                        </td>
                        <td className="min-w-[110px] whitespace-nowrap px-5 py-2 text-right font-bold text-slate-900">
                          {currency(exp.amount)}
                        </td>
                      </tr>
                    );
                  })}
              {!isLoading && expenses.length === 0 ? (
                <tr>
                  <td className="px-5 py-10 text-center text-slate-500" colSpan={6}>
                    Không có dữ liệu
                  </td>
                </tr>
              ) : null}
              {!isLoading && expenses.length > 0 && filteredExpenses.length === 0 ? (
                <tr>
                  <td className="px-5 py-10 text-center text-slate-500" colSpan={6}>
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
            <span className="text-sm font-semibold text-slate-600" title={currency(totalExpense)}>Tổng chi: {compactCurrency(totalExpense)}</span>
          </div>
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            {categoryData.map((item) => {
              const percent = totalExpense > 0 ? (item.amount / totalExpense) * 100 : 0;
              return (
                <div className="min-w-0" key={item.key}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-700" title={item.label}>{item.label}</span>
                    <span className="shrink-0 font-semibold text-slate-900" title={currency(item.amount)}>{compactCurrency(item.amount)} · {Math.round(percent)}%</span>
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
