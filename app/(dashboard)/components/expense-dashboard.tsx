"use client";

import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { vietnamCurrentMonth, vietnamNowDateTime, vietnamToday } from "@/lib/vietnam-date";
import { expenseCategoryKey, expenseCategoryLabel } from "@/lib/expense-category-label";
import { formatDisplayDateTime } from "@/lib/display-date";
import { DateTimeField } from "./date-field";
import { Icon, IconName } from "./icons";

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

type ExpenseForm = {
  amount: string;
  category: Category;
  member: FamilyMember;
  note: string;
  date: string;
};

type Notice = {
  type: "success" | "error";
  message: string;
};

/** Default monthly spending limit (VND) when API has no row yet. */
const DEFAULT_MONTHLY_BUDGET = 20_000_000;

const fallbackCategoryMeta: Omit<CategoryMeta, "id" | "label"> = {
  icon: "banknote",
  badge: "bg-slate-100 text-slate-700 ring-slate-200",
  chart: "#64748b",
};

const defaultCategories: CategoryMeta[] = [
  {
    id: "Food",
    label: "Ăn uống",
    icon: "utensils",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    chart: "#10b981",
  },
  {
    id: "Utilities",
    label: "Điện nước",
    icon: "home",
    badge: "bg-sky-50 text-sky-700 ring-sky-100",
    chart: "#0ea5e9",
  },
  {
    id: "Transport",
    label: "Di chuyển",
    icon: "trendingUp",
    badge: "bg-amber-50 text-amber-700 ring-amber-100",
    chart: "#f59e0b",
  },
  {
    id: "Shopping",
    label: "Mua sắm",
    icon: "wallet",
    badge: "bg-rose-50 text-rose-700 ring-rose-100",
    chart: "#f43f5e",
  },
  {
    id: "Entertainment",
    label: "Giải trí",
    icon: "sparkles",
    badge: "bg-violet-50 text-violet-700 ring-violet-100",
    chart: "#8b5cf6",
  },
  {
    id: "Others",
    label: "Khác",
    icon: "banknote",
    badge: "bg-slate-100 text-slate-700 ring-slate-200",
    chart: "#64748b",
  },
];

const othersCategory: CategoryMeta = {
  id: "Others",
  label: "Khác",
  icon: "banknote",
  badge: "bg-slate-100 text-slate-700 ring-slate-200",
  chart: "#64748b",
};

/** Always keep "Khác" available in expense category dropdowns. */
function ensureOthersCategory(categories: CategoryMeta[]): CategoryMeta[] {
  const hasOthers = categories.some(
    (category) => category.id === "Others" || category.label.trim().toLowerCase() === "khác",
  );

  if (hasOthers) {
    return categories;
  }

  return [...categories, othersCategory];
}

function toDateTimeLocalValue(value: string) {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    return value.slice(0, 16);
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T00:00`;
  }

  return vietnamNowDateTime();
}

function createEmptyForm(member: FamilyMember = "GIA_DINH"): ExpenseForm {
  return {
    amount: "",
    category: "Food",
    member,
    note: "",
    date: vietnamNowDateTime(),
  };
}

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

/** Digits-only string → "25.000" (vi-VN thousand separators). */
function formatAmountInput(value: string) {
  const digits = value.replace(/\D/g, "");

  if (!digits) {
    return "";
  }

  return new Intl.NumberFormat("vi-VN").format(Number(digits));
}

/** Strip thousand separators / non-digits from a typed amount. */
function parseAmountInput(value: string) {
  return value.replace(/\D/g, "");
}

function AmountQuickActions({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <div className="flex flex-wrap gap-1.5">{[["+000", "append"], ["50k", "50000"], ["100k", "100000"], ["200k", "200000"], ["500k", "500000"]].map(([label, amount]) => <button className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50" key={label} onClick={() => onChange(amount === "append" ? (value ? `${value}000` : "") : amount)} type="button">{label}</button>)}</div>;
}

function readThreeDigits(value: number, hasHigherGroup: boolean) {
  const digits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
  const hundred = Math.floor(value / 100);
  const ten = Math.floor((value % 100) / 10);
  const unit = value % 10;
  const words: string[] = [];

  if (hundred > 0) {
    words.push(digits[hundred], "trăm");
  } else if (hasHigherGroup && (ten > 0 || unit > 0)) {
    words.push("không", "trăm");
  }

  if (ten > 1) {
    words.push(digits[ten], "mươi");

    if (unit === 1) {
      words.push("mốt");
    } else if (unit === 5) {
      words.push("lăm");
    } else if (unit > 0) {
      words.push(digits[unit]);
    }
  } else if (ten === 1) {
    words.push("mười");

    if (unit === 5) {
      words.push("lăm");
    } else if (unit > 0) {
      words.push(digits[unit]);
    }
  } else if (unit > 0) {
    if (hundred > 0 || hasHigherGroup) {
      words.push("lẻ");
    }

    words.push(digits[unit]);
  }

  return words.join(" ");
}

function moneyInVietnamese(value: string) {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
    return "";
  }

  const units = ["", "nghìn", "triệu", "tỷ"];
  const groups: number[] = [];
  let remaining = amount;

  while (remaining > 0) {
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
  }

  const words = groups
    .map((group, index) => {
      if (group === 0) {
        return "";
      }

      const higherGroupExists = groups.slice(index + 1).some((item) => item > 0);
      return [readThreeDigits(group, higherGroupExists), units[index]].filter(Boolean).join(" ");
    })
    .filter(Boolean)
    .reverse()
    .join(" ");

  return words ? `${words} đồng` : "";
}

function dateLabel(date: string) {
  return formatDisplayDateTime(toDateTimeLocalValue(date));
}

function creatorLabel(createdBy: string) {
  const normalized = createdBy.trim().toLowerCase();
  if (normalized === "đặng văn quỳnh" || normalized === "dang van quynh") return "quynhdv";
  if (normalized === "nguyễn thu hương" || normalized === "nguyen thu huong") return "huongnt";
  return createdBy || "—";
}

function isSelectedMonth(date: string, selectedMonth: string) {
  return date.slice(0, 7) === selectedMonth;
}

function isSelectedDate(date: string, selectedDate: string) {
  return date.slice(0, 10) === selectedDate;
}

function monthLabel(monthValue: string) {
  const [year, month] = monthValue.split("-").map(Number);

  return new Intl.DateTimeFormat("vi-VN", {
    month: "2-digit",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
}

function monthDateBounds(monthValue: string) {
  const [year, month] = monthValue.split("-").map(Number);
  const lastDay = new Date(year, month, 0).getDate();

  return {
    min: `${monthValue}-01`,
    max: `${monthValue}-${String(lastDay).padStart(2, "0")}`,
  };
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-lg border border-slate-200 bg-white shadow-sm", className)}>{children}</section>;
}

function Button({
  children,
  className,
  variant = "primary",
  type = "button",
  onClick,
  disabled,
}: {
  children: ReactNode;
  className?: string;
  variant?: "primary" | "secondary" | "danger";
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-60",
        variant === "primary" && "bg-slate-950 text-white hover:bg-slate-800",
        variant === "secondary" && "border border-slate-200 bg-white text-slate-800 hover:bg-slate-50",
        variant === "danger" && "bg-rose-600 text-white hover:bg-rose-700",
        className,
      )}
      disabled={disabled}
      onClick={onClick}
      type={type}
    >
      {children}
    </button>
  );
}

function IconButton({
  label,
  children,
  onClick,
  tone = "neutral",
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  tone?: "neutral" | "danger";
}) {
  return (
    <button
      aria-label={label}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-md border transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2",
        tone === "neutral" && "border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-950",
        tone === "danger" && "border-rose-100 text-rose-600 hover:bg-rose-50",
      )}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", className)}>
      {children}
    </span>
  );
}

function Progress({ value, className, colorClass = "bg-emerald-500" }: { value: number; className?: string; colorClass?: string }) {
  return (
    <div className={cn("h-2.5 overflow-hidden rounded-full bg-slate-100", className)}>
      <div className={cn("h-full rounded-full transition-all", colorClass)} style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }} />
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <label className="grid gap-2 text-sm font-medium text-slate-700" htmlFor={id}>
      {label}
      {children}
    </label>
  );
}

function inputClass() {
  return "h-10 rounded-md border border-slate-200 bg-white px-3 text-base text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 md:text-sm";
}

function NoticeToast({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  if (!notice) {
    return null;
  }

  const isSuccess = notice.type === "success";

  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex justify-center px-4 sm:justify-end sm:px-6">
      <div
        className={cn(
          "pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-lg border px-4 py-3 shadow-lg",
          isSuccess ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-900",
        )}
        role="status"
      >
        <span
          className={cn(
            "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md",
            isSuccess ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700",
          )}
        >
          <Icon className="h-4 w-4" name={isSuccess ? "check" : "x"} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{isSuccess ? "Thành công" : "Thất bại"}</p>
          <p className="mt-0.5 text-sm leading-5">{notice.message}</p>
        </div>
        <button
          className={cn(
            "mt-0.5 rounded-md p-1 text-sm font-semibold transition",
            isSuccess ? "text-emerald-700 hover:bg-emerald-100" : "text-rose-700 hover:bg-rose-100",
          )}
          onClick={onClose}
          type="button"
        >
          Đóng
        </button>
      </div>
    </div>
  );
}

function Dialog({
  open,
  title,
  description,
  children,
  onClose,
  icon,
  tone = "neutral",
}: {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  icon?: IconName;
  tone?: "neutral" | "create" | "edit";
}) {
  if (!open) {
    return null;
  }

  const headerTone =
    tone === "create"
      ? "rounded-t-lg border-b border-rose-100/80 bg-gradient-to-r from-rose-50/90 via-white to-amber-50/70"
      : tone === "edit"
        ? "rounded-t-lg border-b border-amber-100/80 bg-gradient-to-r from-amber-50/90 via-white to-rose-50/50"
        : "";

  const iconTone =
    tone === "create"
      ? "bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-100"
      : tone === "edit"
        ? "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-100"
        : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 sm:items-center sm:px-4 sm:py-6" role="presentation">
      <div aria-modal="true" className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-lg" role="dialog">
        <div className={cn("flex items-start justify-between gap-4 p-5", headerTone)}>
          <div className="flex min-w-0 items-start gap-3">
            {icon ? (
              <span className={cn("mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-lg", iconTone)}>
                <Icon className="h-5 w-5" name={icon} />
              </span>
            ) : null}
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-slate-950">{title}</h2>
              {description ? <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p> : null}
            </div>
          </div>
          <IconButton label="Đóng" onClick={onClose}>
            <Icon className="h-4 w-4" name="x" />
          </IconButton>
        </div>
        <div className="p-5 pt-4">{children}</div>
      </div>
    </div>
  );
}

function ExpenseDonut({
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
    <div className="grid gap-4">
      <div className="relative mx-auto h-44 w-44 sm:h-48 sm:w-48">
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
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tổng chi</p>
            <p className="mt-1 text-base font-bold text-slate-950 sm:text-lg">{currency(total)}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        {data.map((item) => {
          const percent = total ? Math.round((item.amount / total) * 100) : 0;
          const meta = categoryMeta[item.category] ?? { id: item.category, label: item.category, ...fallbackCategoryMeta };
          return (
            <div key={item.category}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <div className="flex min-w-0 items-center gap-1.5 font-medium text-slate-800">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: meta.chart }} />
                  <span className="truncate">{meta.label}</span>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-semibold text-slate-800 sm:text-sm">{currency(item.amount)}</p>
                  <p className="text-[11px] text-slate-500">{percent}%</p>
                </div>
              </div>
              <Progress className="mt-1.5 h-1.5" value={percent} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ExpenseDashboard({
  canManageCategories = false,
  defaultMember = "GIA_DINH",
}: {
  canManageCategories?: boolean;
  defaultMember?: FamilyMember;
}) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(vietnamCurrentMonth);
  const monthPicker = useRef<HTMLDetailsElement>(null);
  const yearPicker = useRef<HTMLDetailsElement>(null);
  const expenseRequest = useRef(0);
  const budgetRequest = useRef(0);
  const [monthlyBudget, setMonthlyBudget] = useState(DEFAULT_MONTHLY_BUDGET);
  const [isBudgetDialogOpen, setIsBudgetDialogOpen] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState("");
  const [isBudgetSaving, setIsBudgetSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [memberFilter, setMemberFilter] = useState<FamilyMember | "all">("all");
  const [creatorFilter, setCreatorFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [form, setForm] = useState<ExpenseForm>(() => createEmptyForm(defaultMember));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Expense | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [categories, setCategories] = useState<CategoryMeta[]>(defaultCategories);
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<Category | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const amountInWords = useMemo(() => moneyInVietnamese(form.amount), [form.amount]);

  useEffect(() => {
    if (!notice) {
      return;
    }

    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function showNotice(type: Notice["type"], message: string) {
    setNotice({ type, message });
  }

  const categoryMeta = useMemo(
    () =>
      categories.reduce<Record<string, CategoryMeta>>((meta, category) => {
        meta[category.id] = category;
        return meta;
      }, {}),
    [categories],
  );

  const getCategoryMeta = useCallback((category: Category) => {
    return categoryMeta[category] ?? {
      id: category,
      label: category,
      ...fallbackCategoryMeta,
    };
  }, [categoryMeta]);

  useEffect(() => {
    let isActive = true;

    async function loadCategories() {
      try {
        const response = await fetch("/api/categories?type=EXPENSE");

        if (!response.ok) {
          throw new Error("Không thể tải danh mục.");
        }

        const data = (await response.json()) as { categories: CategoryMeta[] };

        if (isActive && data.categories.length > 0) {
          const nextCategories = ensureOthersCategory(data.categories.map((category) => ({ ...category, label: expenseCategoryLabel(category.label), icon: expenseCategoryKey(category.label) === "cafe & ăn vặt" ? "coffee" : category.icon })));
          setCategories(nextCategories);
          setForm((current) => ({
            ...current,
            category: nextCategories.some((category) => category.id === current.category) ? current.category : nextCategories[0].id,
          }));
        }
      } catch {
        // Keep the default categories if the category request fails.
      }
    }

    void loadCategories();

    return () => {
      isActive = false;
    };
  }, []);

  const loadExpenses = useCallback(async () => {
    const requestId = ++expenseRequest.current;
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/expenses?month=${encodeURIComponent(selectedMonth)}`);

      if (!response.ok) {
        throw new Error("Không thể tải danh sách chi tiêu.");
      }

      const data = (await response.json()) as { expenses: Expense[] };
      if (requestId === expenseRequest.current) setExpenses(data.expenses);
    } catch (loadError) {
      if (requestId === expenseRequest.current) {
        setExpenses([]);
        setError(loadError instanceof Error ? loadError.message : "Không thể tải danh sách chi tiêu.");
      }
    } finally {
      if (requestId === expenseRequest.current) setIsLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    void loadExpenses();
    return () => { expenseRequest.current += 1; };
  }, [loadExpenses]);

  const loadBudget = useCallback(async () => {
    const requestId = ++budgetRequest.current;
    try {
      const response = await fetch(`/api/budgets?month=${encodeURIComponent(selectedMonth)}`);

      if (!response.ok) {
        throw new Error("Không thể tải hạn mức chi tiêu.");
      }

      const data = (await response.json()) as { budget: { month: string; amount: number } };
      if (requestId === budgetRequest.current) setMonthlyBudget(data.budget.amount);
    } catch {
      if (requestId === budgetRequest.current) setMonthlyBudget(DEFAULT_MONTHLY_BUDGET);
    }
  }, [selectedMonth]);

  useEffect(() => {
    void loadBudget();
    return () => { budgetRequest.current += 1; };
  }, [loadBudget]);

  const monthlyExpenses = useMemo(
    () => expenses.filter((item) => isSelectedMonth(item.date, selectedMonth)),
    [selectedMonth, expenses],
  );

  useEffect(() => {
    setDateFilter((current) => (current && current.slice(0, 7) !== selectedMonth ? "" : current));
  }, [selectedMonth]);
  
  const totalExpense = useMemo(() => monthlyExpenses.reduce((sum, item) => sum + item.amount, 0), [monthlyExpenses]);
  const remainingBudget = monthlyBudget - totalExpense;
  const budgetUsage = monthlyBudget > 0 ? (totalExpense / monthlyBudget) * 100 : totalExpense > 0 ? Infinity : 0;
  const budgetUsedPercent = Number.isFinite(budgetUsage) ? Math.round(budgetUsage) : 100;
  const budgetColor = budgetUsage > 100 ? "bg-rose-500" : budgetUsage > 80 ? "bg-amber-500" : "bg-emerald-500";
  const budgetDraftInWords = useMemo(() => moneyInVietnamese(budgetDraft), [budgetDraft]);
  const dateFilterBounds = useMemo(() => monthDateBounds(selectedMonth), [selectedMonth]);

  const expenseByMember = useMemo(
    () =>
      familyMembers.map((member) => {
        const memberExpenses = monthlyExpenses.filter((item) => item.member === member);
        const amount = memberExpenses.reduce((sum, item) => sum + item.amount, 0);
        return {
          member,
          amount,
          count: memberExpenses.length,
          percent: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
        };
      }),
    [monthlyExpenses, totalExpense],
  );

  const expenseByCategory = useMemo(
    () =>
      categories
        .map((category) => ({
          category: category.id,
          amount: monthlyExpenses.filter((item) => item.category === category.id).reduce((sum, item) => sum + item.amount, 0),
        }))
        .filter((item) => item.amount > 0)
        .sort((a, b) => b.amount - a.amount),
    [categories, monthlyExpenses],
  );

  useEffect(() => { setCreatorFilter(""); }, [selectedMonth]);

  const creators = useMemo(
    () => Array.from(new Set(monthlyExpenses.map((item) => creatorLabel(item.createdBy)))).sort((a, b) => a.localeCompare(b, "vi")),
    [monthlyExpenses],
  );

  const filteredExpenses = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return monthlyExpenses
      .filter((item) => categoryFilter === "all" || item.category === categoryFilter)
      .filter((item) => memberFilter === "all" || item.member === memberFilter)
      .filter((item) => !creatorFilter || creatorLabel(item.createdBy) === creatorFilter)
      .filter((item) => !dateFilter || isSelectedDate(item.date, dateFilter))
      .filter((item) => {
        if (!normalizedQuery) {
          return true;
        }

        return (
          item.note.toLowerCase().includes(normalizedQuery) ||
          getCategoryMeta(item.category).label.toLowerCase().includes(normalizedQuery) ||
          memberMeta[item.member].label.toLowerCase().includes(normalizedQuery) ||
          memberMeta[item.member].role.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [categoryFilter, creatorFilter, dateFilter, memberFilter, monthlyExpenses, query, getCategoryMeta]);

  const filteredExpenseIds = useMemo(() => filteredExpenses.map((item) => item.id), [filteredExpenses]);

  const expensesByDay = useMemo(() => {
    const days = new Map<string, Expense[]>();
    for (const item of filteredExpenses) {
      const day = item.date.slice(0, 10);
      days.set(day, [...(days.get(day) ?? []), item]);
    }
    return Array.from(days, ([day, items]) => ({ day, items, total: items.reduce((sum, item) => sum + item.amount, 0) }));
  }, [filteredExpenses]);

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
      if (next.length === current.length) {
        return current;
      }
      return next;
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

  function openBudgetDialog() {
    setBudgetDraft(String(monthlyBudget));
    setIsBudgetDialogOpen(true);
  }

  function closeBudgetDialog() {
    if (isBudgetSaving) {
      return;
    }

    setIsBudgetDialogOpen(false);
    setBudgetDraft("");
  }

  async function handleBudgetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(budgetDraft);

    if (!Number.isInteger(amount) || amount <= 0) {
      showNotice("error", "Hạn mức phải là số nguyên dương.");
      return;
    }

    setIsBudgetSaving(true);

    try {
      const response = await fetch("/api/budgets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month: selectedMonth, amount }),
      });

      if (!response.ok) {
        throw new Error("Không thể lưu hạn mức chi tiêu.");
      }

      const data = (await response.json()) as { budget: { month: string; amount: number } };
      setMonthlyBudget(data.budget.amount);
      setIsBudgetDialogOpen(false);
      setBudgetDraft("");
      showNotice("success", "Đã cập nhật hạn mức chi tiêu tháng.");
    } catch (budgetError) {
      const message = budgetError instanceof Error ? budgetError.message : "Không thể lưu hạn mức chi tiêu.";
      showNotice("error", message);
    } finally {
      setIsBudgetSaving(false);
    }
  }

  function openCreateDialog() {
    setEditingId(null);
    setForm(createEmptyForm(defaultMember));
    setIsFormOpen(true);
  }

  function openEditDialog(expense: Expense) {
    setEditingId(expense.id);
    setForm({
      amount: String(expense.amount),
      category: expense.category,
      member: expense.member,
      note: expense.note,
      date: toDateTimeLocalValue(expense.date),
    });
    setIsFormOpen(true);
  }

  function closeFormDialog() {
    if (isSaving) {
      return;
    }

    setIsFormOpen(false);
    setEditingId(null);
    setForm(createEmptyForm(defaultMember));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(form.amount);

    if (!amount || amount <= 0 || !form.date || isSaving) {
      return;
    }

    const payload = {
      amount,
      category: form.category,
      member: form.member,
      note: form.note.trim() || getCategoryMeta(form.category).label,
      date: form.date,
    };

    const wasEditing = Boolean(editingId);
    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch(editingId ? `/api/expenses/${editingId}` : "/api/expenses", {
        body: JSON.stringify(payload),
        headers: {
          "Content-Type": "application/json",
        },
        method: editingId ? "PATCH" : "POST",
      });

      if (!response.ok) {
        throw new Error(wasEditing ? "Không thể lưu thay đổi chi tiêu." : "Không thể thêm chi tiêu.");
      }

      setIsFormOpen(false);
      setEditingId(null);
      setForm(createEmptyForm(defaultMember));
      await loadExpenses();
      showNotice("success", wasEditing ? "Đã cập nhật khoản chi." : "Đã thêm khoản chi.");
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : "Không thể lưu chi tiêu.";
      setError(message);
      showNotice("error", message);
    } finally {
      setIsSaving(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || isSaving) {
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/expenses/${pendingDelete.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Không thể xóa chi tiêu.");
      }

      setPendingDelete(null);
      await loadExpenses();
      showNotice("success", "Đã xóa khoản chi.");
    } catch (deleteError) {
      const message = deleteError instanceof Error ? deleteError.message : "Không thể xóa chi tiêu.";
      setError(message);
      showNotice("error", message);
    } finally {
      setIsSaving(false);
    }
  }

  function openCategoryDialog() {
    setEditingCategoryId(null);
    setCategoryDraft("");
    setCategoryError(null);
    setIsCategoryDialogOpen(true);
  }

  function startEditCategory(category: CategoryMeta) {
    setEditingCategoryId(category.id);
    setCategoryDraft(category.label);
    setCategoryError(null);
  }

  async function handleCategorySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const label = categoryDraft.trim();

    if (!label) {
      return;
    }

    const wasEditingCategory = Boolean(editingCategoryId);
    setIsSaving(true);
    setCategoryError(null);

    try {
      const response = await fetch(editingCategoryId ? `/api/categories/${editingCategoryId}` : "/api/categories", {
        body: JSON.stringify({ label, type: "EXPENSE" }),
        headers: {
          "Content-Type": "application/json",
        },
        method: editingCategoryId ? "PATCH" : "POST",
      });

      if (!response.ok) {
        throw new Error(wasEditingCategory ? "Không thể sửa danh mục." : "Không thể thêm danh mục.");
      }

      const data = (await response.json()) as { category: CategoryMeta };

      setCategories((current) => {
        if (wasEditingCategory) {
          return current.map((category) => (category.id === data.category.id ? data.category : category));
        }

        return [...current, data.category];
      });

      if (!wasEditingCategory) {
        setForm((current) => ({ ...current, category: data.category.id }));
      }

      setEditingCategoryId(null);
      setCategoryDraft("");
      showNotice("success", wasEditingCategory ? "Đã cập nhật danh mục." : "Đã thêm danh mục.");
    } catch (categorySubmitError) {
      const message = categorySubmitError instanceof Error ? categorySubmitError.message : "Không thể lưu danh mục.";
      setCategoryError(message);
      showNotice("error", message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-3 px-2.5 py-2">
      <NoticeToast notice={notice} onClose={() => setNotice(null)} />
      <div className="grid gap-3 xl:h-[calc(100dvh-1rem)] xl:min-h-[32rem] xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="flex min-w-0 flex-col overflow-hidden xl:min-h-0">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-xl font-bold text-slate-950">Giao dịch hằng ngày</h2>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-slate-600">Chọn tháng</span>
                <details className="relative" ref={monthPicker}>
                  <summary aria-label="Chọn tháng" className={cn(inputClass(), "flex w-28 cursor-pointer list-none items-center justify-between")}>
                    Tháng {selectedMonth.slice(5, 7)} <span aria-hidden="true">▾</span>
                  </summary>
                  <div className="absolute left-0 z-20 mt-1 w-28 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg" style={{ maxHeight: "7.5rem" }}>
                    {Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0")).map((month) => (
                      <button className={cn("block h-10 w-full px-3 text-left text-sm hover:bg-slate-100", month === selectedMonth.slice(5, 7) && "bg-emerald-50 font-semibold text-emerald-700")} key={month} onClick={() => { setSelectedMonth(`${selectedMonth.slice(0, 4)}-${month}`); if (monthPicker.current) monthPicker.current.open = false; }} type="button">
                        Tháng {month}
                      </button>
                    ))}
                  </div>
                </details>
                <details className="relative" ref={yearPicker}>
                  <summary aria-label="Chọn năm" className={cn(inputClass(), "flex w-24 cursor-pointer list-none items-center justify-between")}>
                    {selectedMonth.slice(0, 4)} <span aria-hidden="true">▾</span>
                  </summary>
                  <div className="absolute right-0 z-20 mt-1 w-24 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg" style={{ maxHeight: "7.5rem" }}>
                    {Array.from({ length: 76 }, (_, index) => String(2025 + index)).map((year) => (
                      <button className={cn("block h-10 w-full px-3 text-left text-sm hover:bg-slate-100", year === selectedMonth.slice(0, 4) && "bg-emerald-50 font-semibold text-emerald-700")} key={year} onClick={() => { setSelectedMonth(`${year}-${selectedMonth.slice(5, 7)}`); if (yearPicker.current) yearPicker.current.open = false; }} type="button">
                        {year}
                      </button>
                    ))}
                  </div>
                </details>
                <Button className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={isSaving} onClick={openCreateDialog}>
                  <Icon className="h-4 w-4" name="plus" />
                  Thêm khoản chi
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {expenseByMember.map((item) => {
                const meta = memberMeta[item.member];
                return (
                  <button aria-pressed={memberFilter === item.member} className={cn("rounded-lg border px-3 py-2 text-left ring-1 ring-inset", meta.badge, memberFilter === item.member ? "border-slate-900 ring-2 ring-slate-900" : "border-slate-100")} key={item.member} onClick={() => setMemberFilter((current) => current === item.member ? "all" : item.member)} type="button">
                    <div className="flex items-center gap-2">
                      <span className={cn("h-2.5 w-2.5 rounded-full", meta.dot)} />
                      <p className="text-xs font-semibold uppercase tracking-wide">
                        {meta.label} · {meta.role}
                      </p>
                    </div>
                    <p className="mt-1 text-lg font-bold text-slate-950">{currency(item.amount)}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {item.count} giao dịch · {item.percent}% tổng chi
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="rounded-md bg-rose-100 px-2.5 py-1 font-semibold text-rose-800">Tổng chi tháng này <strong className="ml-1 text-base text-rose-700">{currency(totalExpense)}</strong></span>
                <span className="text-slate-600">Hạn mức <strong className="text-slate-950">{currency(monthlyBudget)}</strong></span>
                <span className={cn("font-semibold", remainingBudget < 0 ? "text-rose-600" : "text-emerald-700")}>
                  {remainingBudget < 0 ? "Vượt hạn mức" : "Còn lại"}: {currency(remainingBudget)}
                </span>
                <Badge className={budgetUsage > 100 ? "bg-rose-50 text-rose-700 ring-rose-100" : budgetUsage > 80 ? "bg-amber-50 text-amber-700 ring-amber-100" : "bg-emerald-50 text-emerald-700 ring-emerald-100"}>{budgetUsedPercent}% đã dùng</Badge>
                <Button className="h-8 px-2 text-xs" onClick={openBudgetDialog} variant="secondary">
                  <Icon className="h-3.5 w-3.5" name="edit" /> Sửa hạn mức
                </Button>
              </div>
              <Progress className="mt-2 h-1.5" colorClass={budgetColor} value={budgetUsage} />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,1fr))]">
              <div className="relative min-w-0">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <Icon className="h-4 w-4" name="search" />
                </span>
                <input className={cn(inputClass(), "w-full pl-9")} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm ghi chú, danh mục..." type="search" value={query} />
              </div>
              <input
                aria-label="Lọc theo ngày"
                className={cn(inputClass(), "min-w-0 w-full")}
                max={dateFilterBounds.max}
                min={dateFilterBounds.min}
                onChange={(event) => setDateFilter(event.target.value)}
                type="date"
                value={dateFilter}
              />
              <select className={cn(inputClass(), "min-w-0 w-full")} onChange={(event) => setCategoryFilter(event.target.value as Category | "all")} value={categoryFilter}>
                <option value="all">Tất cả danh mục</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))}
              </select>
              <select className={cn(inputClass(), "min-w-0 w-full")} onChange={(event) => setMemberFilter(event.target.value as FamilyMember | "all")} value={memberFilter}>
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
              <div className="flex flex-col gap-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-medium text-amber-950">
                  Đã chọn <span className="font-bold">{selectedExpenses.length}</span> giao dịch
                </p>
                <p className="text-sm font-bold text-amber-900">
                  Tổng: -{currency(selectedTotal)}
                </p>
              </div>
            ) : null}
          </div>

          <div className="hidden max-h-[28rem] overflow-auto md:block xl:min-h-0 xl:max-h-none xl:flex-1">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 shadow-sm">
                <tr>
                  <th className="w-10 px-3 py-2">
                    <input
                      aria-label="Chọn tất cả"
                      checked={allVisibleSelected}
                      className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                      disabled={isLoading || filteredExpenseIds.length === 0}
                      onChange={toggleSelectAllVisible}
                      ref={(input) => {
                        if (input) {
                          input.indeterminate = someVisibleSelected;
                        }
                      }}
                      type="checkbox"
                    />
                  </th>
                  <th className="px-4 py-2 font-semibold">Ngày</th>
                  <th className="px-4 py-2 font-semibold">Danh mục</th>
                  <th className="px-4 py-2 font-semibold">Người</th>
                  <th className="px-4 py-2 font-semibold">Ghi chú</th>
                  <th className="px-4 py-2 text-right font-semibold">Số tiền</th>
                  <th className="px-4 py-2 font-semibold">Người tạo</th>
                  <th className="px-4 py-2 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td className="px-5 py-10 text-center text-sm text-slate-500" colSpan={8}>
                      Đang tải chi tiêu...
                    </td>
                  </tr>
                ) : null}
                {!isLoading && error ? (
                  <tr>
                    <td className="px-5 py-10 text-center text-sm text-rose-600" colSpan={8}>
                      {error}
                    </td>
                  </tr>
                ) : null}
                {!isLoading && !error
                  ? filteredExpenses.map((expense) => {
                  const meta = getCategoryMeta(expense.category);
                  const member = memberMeta[expense.member];
                  const isSelected = selectedIds.includes(expense.id);

                  return (
                    <tr
                      className={cn(
                        "bg-white transition hover:bg-amber-50/40",
                        isSelected && "bg-amber-50/60",
                      )}
                      key={expense.id}
                    >
                      <td className="px-3 py-2">
                        <input
                          aria-label={`Chọn chi tiêu ${expense.id}`}
                          checked={isSelected}
                          className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                          onChange={() => toggleSelectExpense(expense.id)}
                          type="checkbox"
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 font-medium text-slate-700">{dateLabel(expense.date)}</td>
                      <td className="px-4 py-2">
                        <Badge className={meta.badge}>
                          <Icon className="h-3.5 w-3.5" name={meta.icon} />
                          {meta.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-2">
                        <Badge className={member.badge}>
                          <span className={cn("h-2 w-2 rounded-full", member.dot)} />
                          {member.label}
                        </Badge>
                      </td>
                      <td className="max-w-[14rem] px-4 py-2 text-slate-600">
                        <div className="truncate" title={expense.note}>{expense.note}</div>
                        <span className="mt-1 inline-block text-xs font-medium text-slate-400">
                          Chi tiêu - {member.role}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-right font-bold text-slate-950">
                        -{currency(expense.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-sm font-medium text-slate-600">
                        {creatorLabel(expense.createdBy)}
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex justify-end gap-2">
                          <IconButton label="Edit expense" onClick={() => openEditDialog(expense)}>
                            <Icon className="h-4 w-4" name="edit" />
                          </IconButton>
                          <IconButton label="Delete expense" onClick={() => setPendingDelete(expense)} tone="danger">
                            <Icon className="h-4 w-4" name="trash" />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  );
                })
                  : null}
                {!isLoading && !error && filteredExpenses.length === 0 ? (
                  <tr>
                    <td className="px-5 py-10 text-center text-sm text-slate-500" colSpan={8}>
                      Không tìm thấy chi tiêu phù hợp.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 p-3 md:hidden">
            {isLoading ? <p className="py-4 text-center text-sm text-slate-500">Đang tải chi tiêu...</p> : error ? <p className="py-4 text-center text-sm text-rose-600">{error}</p> : expensesByDay.length === 0 ? <p className="py-4 text-center text-sm text-slate-500">Không tìm thấy chi tiêu phù hợp.</p> : expensesByDay.map(({ day, items, total }) => (
              <section key={day}>
                <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold text-slate-500"><span>{day === vietnamToday() ? "Hôm nay · " : ""}{day.slice(8, 10)}/{day.slice(5, 7)}/{day.slice(0, 4)}</span><span>-{currency(total)}</span></div>
                <div className="space-y-2">{items.map((expense) => {
                  const meta = getCategoryMeta(expense.category);
                  const member = memberMeta[expense.member];
                  return <div className="flex items-center gap-2 rounded-lg border border-slate-200 p-2" key={expense.id}>
                    <input aria-label={`Chọn chi tiêu ${expense.id}`} checked={selectedIds.includes(expense.id)} className="h-4 w-4 shrink-0" onChange={() => toggleSelectExpense(expense.id)} type="checkbox" />
                    <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", meta.badge)}><Icon className="h-4 w-4" name={meta.icon} /></span>
                    <button className="min-w-0 flex-1 text-left" onClick={() => openEditDialog(expense)} type="button"><span className="block truncate text-sm font-semibold text-slate-900">{expense.note || meta.label}</span><span className={cn("mt-1 inline-flex rounded px-1.5 py-0.5 text-xs font-semibold", member.badge)}>{member.label}</span></button>
                    <div className="shrink-0 text-right"><p className="text-sm font-bold text-slate-900">-{currency(expense.amount)}</p><p className="text-xs text-slate-500">{expense.date.includes("T") ? expense.date.slice(11, 16) : "00:00"}</p></div>
                    <IconButton label="Xóa khoản chi" onClick={() => setPendingDelete(expense)} tone="danger"><Icon className="h-4 w-4" name="trash" /></IconButton>
                  </div>;
                })}</div>
              </section>
            ))}
          </div>
        </Card>

        <Card className="p-5 xl:min-h-0 xl:overflow-auto">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-950">Biểu đồ trực quan</h2>
              <p className="mt-1 text-sm text-slate-500">Tỷ trọng theo danh mục.</p>
            </div>
            <Badge className="shrink-0 bg-slate-100 text-slate-700 ring-slate-200">{monthLabel(selectedMonth)}</Badge>
          </div>
          <ExpenseDonut categoryMeta={categoryMeta} data={expenseByCategory} total={totalExpense} />
        </Card>
      </div>

      <Dialog
        description={`Đặt hạn mức chi tiêu cho ${monthLabel(selectedMonth)}.`}
        icon="edit"
        onClose={closeBudgetDialog}
        open={isBudgetDialogOpen}
        title="Sửa hạn mức chi tiêu tháng"
        tone="edit"
      >
        <form className="grid gap-4" onSubmit={handleBudgetSubmit}>
          <fieldset className="grid gap-4 disabled:opacity-70" disabled={isBudgetSaving}>
            <Field id="monthly-budget" label="Hạn mức (VND)">
              <input
                className={cn(inputClass(), "tabular-nums")}
                id="monthly-budget"
                inputMode="numeric"
                onChange={(event) => setBudgetDraft(parseAmountInput(event.target.value))}
                placeholder="Ví dụ: 20.000.000"
                required
                type="text"
                value={formatAmountInput(budgetDraft)}
              />
            </Field>
            <AmountQuickActions value={budgetDraft} onChange={setBudgetDraft} />
            {budgetDraftInWords ? (
              <p className="text-xs font-semibold capitalize text-amber-700">{budgetDraftInWords}</p>
            ) : null}
          </fieldset>
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button className="w-full sm:w-fit" disabled={isBudgetSaving} onClick={closeBudgetDialog} variant="secondary">
              Hủy
            </Button>
            <Button className="w-full sm:w-fit" disabled={isBudgetSaving} type="submit">
              {isBudgetSaving ? "Đang lưu..." : "Lưu hạn mức"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        description="Nhập số tiền, danh mục, người chi và ngày phát sinh."
        icon={editingId ? "edit" : "wallet"}
        onClose={closeFormDialog}
        open={isFormOpen}
        title={editingId ? "Sửa khoản chi" : "Thêm khoản chi"}
        tone={editingId ? "edit" : "create"}
      >
        <form className="grid gap-4" onSubmit={handleSubmit}>
          <fieldset className="grid gap-4 disabled:opacity-70" disabled={isSaving}>
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-3.5 shadow-sm shadow-emerald-100/40">
              <label className="grid gap-2 text-sm font-medium text-emerald-900" htmlFor="amount">
                <span className="flex items-center gap-1.5">
                  <Icon className="h-4 w-4 text-emerald-600" name="banknote" />
                  Số tiền
                </span>
                <div className="relative">
                  <input
                    autoFocus
                    className={cn(
                      inputClass(),
                      "h-12 w-full min-w-0 border-emerald-200 bg-white pr-10 text-lg font-bold tabular-nums text-slate-950 focus:border-emerald-500 focus:ring-emerald-100 md:text-lg",
                    )}
                    id="amount"
                    inputMode="numeric"
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        amount: parseAmountInput(event.target.value),
                      }))
                    }
                    placeholder="Ví dụ: 250.000"
                    required
                    type="text"
                    value={formatAmountInput(form.amount)}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-bold text-emerald-700">đ</span>
                </div>
              </label>
              <div className="mt-2"><AmountQuickActions value={form.amount} onChange={(amount) => setForm((current) => ({ ...current, amount }))} /></div>
              {amountInWords ? <p className="mt-2 text-xs font-semibold capitalize text-emerald-700">{amountInWords}</p> : null}
            </div>

            <div className="grid gap-2">
              <span className="text-sm font-medium text-slate-700">Người chi</span>
              <div aria-label="Người chi" className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup">
                {familyMembers.map((member) => {
                  const meta = memberMeta[member];
                  const selected = form.member === member;
                  const shortLabel = member === "CON" || member === "GIA_DINH" ? meta.role : meta.label;

                  return (
                    <button
                      aria-checked={selected}
                      className={cn(
                        "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-bold transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-1",
                        meta.badge,
                        selected ? "ring-2 ring-slate-900/15 ring-offset-1" : "opacity-80 hover:opacity-100",
                      )}
                      disabled={isSaving}
                      key={member}
                      onClick={() => setForm((current) => ({ ...current, member }))}
                      role="radio"
                      type="button"
                    >
                      <span className={cn("h-2 w-2 rounded-full", meta.dot)} />
                      {shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div className="grid gap-2 text-sm font-medium text-slate-700">
                <span className="flex h-5 items-center gap-2">
                  Danh mục
                  <Badge className={cn("normal-case", getCategoryMeta(form.category).badge)}>
                    <Icon className="h-3 w-3" name={getCategoryMeta(form.category).icon} />
                    {getCategoryMeta(form.category).label}
                  </Badge>
                </span>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Danh mục">
                  {categories.map((category) => <button aria-checked={form.category === category.id} className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-2 text-xs font-semibold ring-1 ring-inset", category.badge, form.category === category.id && "ring-2 ring-slate-800")} key={category.id} onClick={() => setForm((current) => ({ ...current, category: category.id }))} role="radio" type="button"><Icon className="h-4 w-4" name={category.icon} />{category.label}</button>)}
                  {canManageCategories ? (
                    <IconButton label="Sửa danh mục" onClick={openCategoryDialog}>
                      <Icon className="h-4 w-4" name="edit" />
                    </IconButton>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-2 text-sm font-medium text-slate-700">
                <span className="flex h-5 items-center">Ngày phát sinh</span>
                <DateTimeField
                  className={cn(inputClass(), "w-full min-w-0")}
                  id="date"
                  onChange={(next) => setForm((current) => ({ ...current, date: next }))}
                  required
                  value={form.date}
                />
              </div>
            </div>

            <Field id="note" label="Ghi chú">
              <input
                className={inputClass()}
                id="note"
                onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
                placeholder="Ví dụ: Siêu thị, tiền điện..."
                value={form.note}
              />
            </Field>
            <div className="flex flex-wrap gap-1.5">{["Ăn sáng", "Cafe", "Đi chợ", "Đổ xăng"].map((note) => <button className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700" key={note} onClick={() => setForm((current) => ({ ...current, note }))} type="button">{note}</button>)}</div>
          </fieldset>

          {form.amount && Number(form.amount) > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tóm tắt</span>
              <span className="text-sm font-bold text-slate-950">{currency(Number(form.amount))}</span>
              <Badge className={memberMeta[form.member].badge}>
                <span className={cn("h-1.5 w-1.5 rounded-full", memberMeta[form.member].dot)} />
                {memberMeta[form.member].role}
              </Badge>
              <Badge className={getCategoryMeta(form.category).badge}>
                <Icon className="h-3.5 w-3.5" name={getCategoryMeta(form.category).icon} />
                {getCategoryMeta(form.category).label}
              </Badge>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button className="w-full sm:w-fit" disabled={isSaving} onClick={closeFormDialog} variant="secondary">
              Hủy
            </Button>
            <Button className="w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-fit" disabled={isSaving} type="submit">
              {isSaving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Thêm khoản chi"}
            </Button>
          </div>
        </form>
      </Dialog>

      {canManageCategories ? (
        <Dialog description="Thêm danh mục chi tiêu mới hoặc sửa tên danh mục đang có." onClose={() => setIsCategoryDialogOpen(false)} open={isCategoryDialogOpen} title="Quản lý danh mục chi tiêu">
          <form className="grid gap-4" onSubmit={handleCategorySubmit}>
            <Field id="category-label" label={editingCategoryId ? "Tên danh mục mới" : "Thêm danh mục"}>
              <input
                className={inputClass()}
                id="category-label"
                maxLength={40}
                onChange={(event) => setCategoryDraft(event.target.value)}
                placeholder="Ví dụ: Y tế, Học phí..."
                required
                type="text"
                value={categoryDraft}
              />
            </Field>
            {categoryError ? <p className="text-sm font-semibold text-rose-600">{categoryError}</p> : null}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              {editingCategoryId ? (
                <Button
                  className="w-full sm:w-fit"
                  disabled={isSaving}
                  onClick={() => {
                    setEditingCategoryId(null);
                    setCategoryDraft("");
                    setCategoryError(null);
                  }}
                  variant="secondary"
                >
                  Hủy sửa
                </Button>
              ) : null}
              <Button className="w-full sm:w-fit" disabled={isSaving} type="submit">
                {isSaving ? "Đang lưu..." : editingCategoryId ? "Lưu danh mục" : "Thêm danh mục"}
              </Button>
            </div>
          </form>

          <div className="mt-5 max-h-64 space-y-2 overflow-y-auto">
            {categories.map((category) => (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3" key={category.id}>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: category.chart }} />
                  <span className="text-sm font-semibold text-slate-800">{category.label}</span>
                </div>
                <IconButton label={`Sửa ${category.label}`} onClick={() => startEditCategory(category)}>
                  <Icon className="h-4 w-4" name="edit" />
                </IconButton>
              </div>
            ))}
          </div>
        </Dialog>
      ) : null}

      <Dialog description={pendingDelete ? `Khoản chi "${pendingDelete.note}" sẽ được xóa khỏi danh sách.` : "Xác nhận xóa khoản chi."} onClose={() => setPendingDelete(null)} open={Boolean(pendingDelete)} title="Xóa khoản chi?">
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button className="w-full sm:w-fit" disabled={isSaving} onClick={() => setPendingDelete(null)} variant="secondary">
            Hủy
          </Button>
          <Button className="w-full sm:w-fit" disabled={isSaving} onClick={confirmDelete} variant="danger">
            {isSaving ? "Đang xóa..." : "Xóa"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
