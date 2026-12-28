"use client";

import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { vietnamCurrentMonth, vietnamToday } from "@/lib/vietnam-date";
import { formatDisplayDate } from "@/lib/display-date";
import { DateField } from "./date-field";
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

type IncomeForm = {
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

const fallbackCategoryMeta: Omit<CategoryMeta, "id" | "label"> = {
  icon: "banknote",
  badge: "bg-slate-100 text-slate-700 ring-slate-200",
  chart: "#64748b",
};

const defaultCategories: CategoryMeta[] = [
  {
    id: "Salary",
    label: "Lương",
    icon: "briefcase",
    badge: "bg-blue-50 text-blue-700 ring-blue-100",
    chart: "#3b82f6",
  },
  {
    id: "Freelance",
    label: "Làm thêm",
    icon: "sparkles",
    badge: "bg-violet-50 text-violet-700 ring-violet-100",
    chart: "#8b5cf6",
  },
  {
    id: "Bonus",
    label: "Thưởng",
    icon: "gift",
    badge: "bg-rose-50 text-rose-700 ring-rose-100",
    chart: "#f43f5e",
  },
  {
    id: "Investment",
    label: "Đầu tư",
    icon: "barChart",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    chart: "#10b981",
  },
  {
    id: "Gift",
    label: "Biếu tặng",
    icon: "heart",
    badge: "bg-amber-50 text-amber-700 ring-amber-100",
    chart: "#f59e0b",
  },
  {
    id: "Income_Others",
    label: "Khác",
    icon: "banknote",
    badge: "bg-slate-100 text-slate-700 ring-slate-200",
    chart: "#64748b",
  },
];

function createEmptyForm(member: FamilyMember = "CK", defaultCategory: Category = "Salary"): IncomeForm {
  return {
    amount: "",
    category: defaultCategory,
    member,
    note: "",
    date: vietnamToday(),
  };
}

const familyMembers: FamilyMember[] = ["CK", "VK", "CON"];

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

/** Digits-only string → "150.000" (vi-VN thousand separators). */
function formatAmountInput(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) {
    return "";
  }
  const normalized = digits.replace(/^0+(?=\d)/, "");
  if (!normalized || Number(normalized) === 0) {
    return "";
  }
  return new Intl.NumberFormat("vi-VN").format(Number(normalized));
}

/** Strip thousand separators / non-digits from a typed amount. */
function parseAmountInput(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 15);
  return digits.replace(/^0+(?=\d)/, "");
}

function AmountQuickActions({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const presets: Array<[string, string]> = [
    ["+000", "append"],
    ["500k", "500000"],
    ["1M", "1000000"],
    ["5M", "5000000"],
    ["10M", "10000000"],
  ];

  return (
    <div className="flex flex-wrap gap-1.5">
      {presets.map(([label, amount]) => (
        <button
          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          key={label}
          onClick={() =>
            onChange(
              amount === "append"
                ? value && value !== "0"
                  ? parseAmountInput(`${value}000`)
                  : ""
                : amount,
            )
          }
          type="button"
        >
          {label}
        </button>
      ))}
    </div>
  );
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
  return formatDisplayDate(date);
}

function isSelectedMonth(date: string, selectedMonth: string) {
  return date.slice(0, 7) === selectedMonth;
}

function monthLabel(monthValue: string) {
  const [year, month] = monthValue.split("-").map(Number);

  return new Intl.DateTimeFormat("vi-VN", {
    month: "2-digit",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
}

function shiftMonth(monthValue: string, delta: number) {
  const [year, month] = monthValue.split("-").map(Number);
  const nextDate = new Date(year, month - 1 + delta, 1);
  const y = nextDate.getFullYear();
  const m = String(nextDate.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function MonthPickerYYYYMM({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextMonth: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const currentYear = Number(value.slice(0, 4)) || new Date().getFullYear();
  const currentMonth = value.slice(5, 7);
  const [viewYear, setViewYear] = useState(currentYear);

  useEffect(() => {
    setViewYear(Number(value.slice(0, 4)) || new Date().getFullYear());
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [isOpen]);

  return (
    <div className="relative flex items-center gap-1.5" ref={containerRef}>
      <span className="hidden text-xs font-medium text-slate-600 sm:inline">Chọn tháng</span>
      <div className="inline-flex h-9 items-center rounded-md border border-slate-200 bg-white shadow-sm">
        <button
          aria-label="Tháng trước"
          className="grid h-full w-7 place-items-center text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
          onClick={() => onChange(shiftMonth(value, -1))}
          type="button"
        >
          ‹
        </button>
        <button
          aria-expanded={isOpen}
          aria-label="Chọn tháng (YYYY-MM)"
          className="inline-flex h-full items-center gap-1.5 border-x border-slate-100 px-2.5 text-xs font-semibold tabular-nums text-slate-900 transition hover:bg-slate-50 sm:text-sm"
          onClick={() => setIsOpen((prev) => !prev)}
          type="button"
        >
          <Icon className="h-3.5 w-3.5 text-emerald-600" name="calendar" />
          <span>{value}</span>
        </button>
        <button
          aria-label="Tháng sau"
          className="grid h-full w-7 place-items-center text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
          onClick={() => onChange(shiftMonth(value, 1))}
          type="button"
        >
          ›
        </button>
      </div>

      {isOpen ? (
        <div className="absolute right-0 top-full z-30 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <button
              aria-label="Năm trước"
              className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
              onClick={() => setViewYear((y) => y - 1)}
              type="button"
            >
              ‹
            </button>
            <span className="text-sm font-bold tabular-nums text-slate-900">{viewYear}</span>
            <button
              aria-label="Năm sau"
              className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
              onClick={() => setViewYear((y) => y + 1)}
              type="button"
            >
              ›
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, idx) => String(idx + 1).padStart(2, "0")).map((m) => {
              const candidate = `${viewYear}-${m}`;
              const isSelected = viewYear === currentYear && m === currentMonth;
              return (
                <button
                  className={cn(
                    "h-8 rounded-md text-xs font-semibold tabular-nums transition",
                    isSelected
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-50 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700",
                  )}
                  key={m}
                  onClick={() => {
                    onChange(candidate);
                    setIsOpen(false);
                  }}
                  type="button"
                >
                  T{Number(m)}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-xl border border-slate-200 bg-white shadow-sm", className)}>{children}</section>;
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
        "inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-3.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-1 disabled:pointer-events-none disabled:opacity-60 sm:text-sm",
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
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-1",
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
    <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset", className)}>
      {children}
    </span>
  );
}

function Progress({ value, color, className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-slate-100", className)}>
      <div
        className="h-full rounded-full bg-emerald-500 transition-all"
        style={{
          width: `${Math.min(Math.max(value, 0), 100)}%`,
          ...(color ? { backgroundColor: color } : {}),
        }}
      />
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-medium text-slate-700" htmlFor={id}>
      {label}
      {children}
    </label>
  );
}

function inputClass() {
  return "h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";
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

/**
 * Responsive Dialog:
 * - Mobile (< 768px): Bottom Sheet sliding from bottom (`rounded-t-2xl`, `max-h-[90dvh]`)
 * - Desktop (>= 768px): Compact centered Modal (`md:rounded-xl`, `max-w-lg`)
 */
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
      ? "border-b border-emerald-100/80 bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/50"
      : tone === "edit"
        ? "border-b border-amber-100/80 bg-gradient-to-r from-amber-50/90 via-white to-emerald-50/40"
        : "border-b border-slate-100";

  const iconTone =
    tone === "create"
      ? "bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100"
      : tone === "edit"
        ? "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-100"
        : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 md:items-center md:px-4 md:py-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <div
        aria-modal="true"
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl md:max-h-[88dvh] md:rounded-xl"
        role="dialog"
      >
        <div className="shrink-0 bg-white pt-2 md:hidden" aria-hidden="true">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-200" />
        </div>
        <div className={cn("flex shrink-0 items-start justify-between gap-3 px-4 py-3.5 sm:px-5", headerTone)}>
          <div className="flex min-w-0 items-start gap-3">
            {icon ? (
              <span className={cn("mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg", iconTone)}>
                <Icon className="h-4 w-4" name={icon} />
              </span>
            ) : null}
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-slate-950">{title}</h2>
              {description ? <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p> : null}
            </div>
          </div>
          <IconButton label="Đóng" onClick={onClose}>
            <Icon className="h-4 w-4" name="x" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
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
    <div className="grid gap-4">
      <div className="relative mx-auto h-40 w-40 sm:h-44 sm:w-44">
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
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tổng thu</p>
            <p className="mt-0.5 text-sm font-bold text-slate-950 sm:text-base">{currency(total)}</p>
          </div>
        </div>
      </div>

      {data.length === 0 ? (
        <p className="py-2 text-center text-xs text-slate-400">Chưa có khoản thu trong tháng.</p>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          {data.map((item) => {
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
                    <p className="font-semibold text-slate-900">{currency(item.amount)}</p>
                    <p className="text-[11px] text-slate-500">{percent}%</p>
                  </div>
                </div>
                <Progress className="mt-1" color={meta.chart} value={percent} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function IncomeDashboard({
  canManageCategories = false,
  defaultMember = "CK",
}: {
  canManageCategories?: boolean;
  defaultMember?: FamilyMember;
}) {
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(vietnamCurrentMonth);
  const incomeRequest = useRef(0);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [memberFilter, setMemberFilter] = useState<FamilyMember | "all">("all");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [form, setForm] = useState<IncomeForm>(() => createEmptyForm(defaultMember));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Income | null>(null);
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
    if (!isFormOpen) return;
    const frame = window.requestAnimationFrame(() => {
      amountInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isFormOpen]);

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

  const getCategoryMeta = useCallback(
    (category: Category) => {
      return (
        categoryMeta[category] ?? {
          id: category,
          label: category,
          ...fallbackCategoryMeta,
        }
      );
    },
    [categoryMeta],
  );

  useEffect(() => {
    let isActive = true;

    async function loadCategories() {
      try {
        const response = await fetch("/api/categories?type=INCOME");

        if (!response.ok) {
          throw new Error("Không thể tải danh mục.");
        }

        const data = (await response.json()) as { categories: CategoryMeta[] };

        if (isActive && data.categories.length > 0) {
          setCategories(data.categories);

          setForm((current) => ({
            ...current,
            category: data.categories.some((category) => category.id === current.category)
              ? current.category
              : data.categories[0].id,
          }));
        }
      } catch {
        // Keep fallback defaultCategories when category fetch fails
      }
    }

    void loadCategories();

    return () => {
      isActive = false;
    };
  }, []);

  const loadIncomes = useCallback(async () => {
    const requestId = ++incomeRequest.current;
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/incomes?month=${encodeURIComponent(selectedMonth)}`);

      if (!response.ok) {
        throw new Error("Không thể tải danh sách thu nhập.");
      }

      const data = (await response.json()) as { incomes: Income[] };
      if (requestId === incomeRequest.current) {
        setIncomes(data.incomes);
      }
    } catch (loadError) {
      if (requestId === incomeRequest.current) {
        setIncomes([]);
        setError(loadError instanceof Error ? loadError.message : "Không thể tải danh sách thu nhập.");
      }
    } finally {
      if (requestId === incomeRequest.current) {
        setIsLoading(false);
      }
    }
  }, [selectedMonth]);

  useEffect(() => {
    void loadIncomes();
    return () => {
      incomeRequest.current += 1;
    };
  }, [loadIncomes]);

  const monthlyIncomes = useMemo(
    () => incomes.filter((item) => isSelectedMonth(item.date, selectedMonth)),
    [selectedMonth, incomes],
  );

  const totalIncome = useMemo(
    () => monthlyIncomes.reduce((sum, item) => sum + item.amount, 0),
    [monthlyIncomes],
  );

  const incomeByMember = useMemo(
    () =>
      familyMembers.map((member) => {
        const memberIncomes = monthlyIncomes.filter((item) => item.member === member);
        const amount = memberIncomes.reduce((sum, item) => sum + item.amount, 0);
        return {
          member,
          amount,
          count: memberIncomes.length,
          percent: totalIncome > 0 ? Math.round((amount / totalIncome) * 100) : 0,
        };
      }),
    [monthlyIncomes, totalIncome],
  );

  const incomeByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of monthlyIncomes) {
      map.set(item.category, (map.get(item.category) ?? 0) + item.amount);
    }
    return Array.from(map, ([category, amount]) => ({ category, amount }))
      .filter((item) => item.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [monthlyIncomes]);

  const filteredIncomes = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return monthlyIncomes
      .filter((item) => categoryFilter === "all" || item.category === categoryFilter)
      .filter((item) => memberFilter === "all" || item.member === memberFilter)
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
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  }, [categoryFilter, memberFilter, monthlyIncomes, query, getCategoryMeta]);

  const incomesByDay = useMemo(() => {
    const days = new Map<string, Income[]>();
    for (const item of filteredIncomes) {
      const day = item.date.slice(0, 10);
      days.set(day, [...(days.get(day) ?? []), item]);
    }
    return Array.from(days, ([day, items]) => ({
      day,
      items,
      total: items.reduce((sum, item) => sum + item.amount, 0),
    }));
  }, [filteredIncomes]);

  const filteredIncomeIds = useMemo(() => filteredIncomes.map((item) => item.id), [filteredIncomes]);

  const allVisibleSelected =
    filteredIncomeIds.length > 0 && filteredIncomeIds.every((id) => selectedIds.includes(id));

  const someVisibleSelected =
    filteredIncomeIds.some((id) => selectedIds.includes(id)) && !allVisibleSelected;

  const selectedIncomes = useMemo(
    () => filteredIncomes.filter((item) => selectedIds.includes(item.id)),
    [filteredIncomes, selectedIds],
  );

  const selectedTotal = useMemo(
    () => selectedIncomes.reduce((sum, item) => sum + item.amount, 0),
    [selectedIncomes],
  );

  useEffect(() => {
    setSelectedIds((current) => {
      const next = current.filter((id) => filteredIncomeIds.includes(id));
      if (next.length === current.length) {
        return current;
      }
      return next;
    });
  }, [filteredIncomeIds]);

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds((current) => current.filter((id) => !filteredIncomeIds.includes(id)));
      return;
    }

    setSelectedIds((current) => Array.from(new Set([...current, ...filteredIncomeIds])));
  }

  function toggleSelectIncome(id: number) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((itemId) => itemId !== id) : [...current, id],
    );
  }

  function openCreateDialog() {
    const defaultCat = categories[0]?.id ?? "Salary";
    const defaultDate =
      vietnamToday().slice(0, 7) === selectedMonth ? vietnamToday() : `${selectedMonth}-01`;
    setEditingId(null);
    setForm({
      ...createEmptyForm(defaultMember, defaultCat),
      date: defaultDate,
    });
    setIsFormOpen(true);
  }

  function openEditDialog(income: Income) {
    setEditingId(income.id);
    setForm({
      amount: String(income.amount),
      category: income.category,
      member: income.member,
      note: income.note,
      date: income.date.slice(0, 10),
    });
    setIsFormOpen(true);
  }

  function closeFormDialog() {
    if (isSaving) {
      return;
    }

    setIsFormOpen(false);
    setEditingId(null);
    setForm(createEmptyForm(defaultMember, categories[0]?.id ?? "Salary"));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanDigits = parseAmountInput(form.amount);
    const amount = Number(cleanDigits);

    if (!cleanDigits || !Number.isSafeInteger(amount) || amount <= 0 || !form.date || isSaving) {
      showNotice("error", "Vui lòng nhập số tiền hợp lệ lớn hơn 0.");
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
      const response = await fetch(editingId ? `/api/incomes/${editingId}` : "/api/incomes", {
        body: JSON.stringify(payload),
        headers: {
          "Content-Type": "application/json",
        },
        method: editingId ? "PATCH" : "POST",
      });

      if (!response.ok) {
        throw new Error(wasEditing ? "Không thể lưu thay đổi khoản thu." : "Không thể thêm khoản thu.");
      }

      setIsFormOpen(false);
      setEditingId(null);
      setForm(createEmptyForm(defaultMember, categories[0]?.id ?? "Salary"));
      await loadIncomes();
      showNotice("success", wasEditing ? "Đã cập nhật khoản thu." : "Đã thêm khoản thu.");
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : "Không thể lưu khoản thu.";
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
      const response = await fetch(`/api/incomes/${pendingDelete.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Không thể xóa khoản thu.");
      }

      setPendingDelete(null);
      await loadIncomes();
      showNotice("success", "Đã xóa khoản thu.");
    } catch (deleteError) {
      const message = deleteError instanceof Error ? deleteError.message : "Không thể xóa khoản thu.";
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
      const response = await fetch(
        editingCategoryId ? `/api/categories/${editingCategoryId}` : "/api/categories",
        {
          body: JSON.stringify({ label, type: "INCOME" }),
          headers: {
            "Content-Type": "application/json",
          },
          method: editingCategoryId ? "PATCH" : "POST",
        },
      );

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
      const message =
        categorySubmitError instanceof Error ? categorySubmitError.message : "Không thể lưu danh mục.";
      setCategoryError(message);
      showNotice("error", message);
    } finally {
      setIsSaving(false);
    }
  }

  const today = vietnamToday();

  return (
    <div className="flex w-full flex-col gap-3 px-2.5 py-2">
      <NoticeToast notice={notice} onClose={() => setNotice(null)} />

      <div className="grid gap-3 xl:h-[calc(100dvh-1rem)] xl:min-h-[32rem] xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {/* Left Column: Monthly Transactions */}
        <Card className="flex min-w-0 flex-col overflow-hidden xl:min-h-0">
          <div className="flex shrink-0 flex-col gap-2.5 border-b border-slate-100 p-3">
            {/* Compact Top Row: Title on left, Month Selector (YYYY-MM) + "+ Thêm khoản thu" on right */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-lg font-bold text-slate-950 sm:text-xl">Thu nhập hằng tháng</h1>
              <div className="flex flex-wrap items-center gap-2">
                <MonthPickerYYYYMM onChange={setSelectedMonth} value={selectedMonth} />
                <Button
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                  disabled={isSaving}
                  onClick={openCreateDialog}
                >
                  <Icon className="h-4 w-4" name="plus" />
                  Thêm khoản thu
                </Button>
              </div>
            </div>

            {/* Compact Summary Bar: Total This Month | Clickable CK / VK / CON */}
            <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-2 lg:flex-row lg:items-stretch">
              <button
                aria-pressed={memberFilter === "all"}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition lg:min-w-[215px] lg:flex-col lg:items-start lg:justify-center",
                  memberFilter === "all"
                    ? "border-emerald-300 bg-emerald-50 ring-1 ring-inset ring-emerald-200"
                    : "border-emerald-100 bg-white hover:bg-emerald-50/50",
                )}
                onClick={() => setMemberFilter("all")}
                type="button"
              >
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                    Tổng thu tháng này
                  </span>
                </div>
                <div className="text-right lg:mt-1 lg:text-left">
                  <p className="text-base font-bold tabular-nums text-emerald-700 sm:text-lg">
                    +{currency(totalIncome)}
                  </p>
                  <p className="text-[11px] text-slate-500">{monthlyIncomes.length} khoản thu</p>
                </div>
              </button>

              <div className="grid flex-1 grid-cols-3 gap-1.5 sm:gap-2">
                {incomeByMember.map((item) => {
                  const meta = memberMeta[item.member];
                  const isActive = memberFilter === item.member;
                  return (
                    <button
                      aria-pressed={isActive}
                      className={cn(
                        "rounded-lg border px-2 py-1.5 text-left ring-1 ring-inset transition sm:px-3 sm:py-2",
                        meta.badge,
                        isActive
                          ? "border-slate-900 ring-2 ring-slate-900"
                          : "border-slate-100 hover:brightness-95",
                      )}
                      key={item.member}
                      onClick={() =>
                        setMemberFilter((current) => (current === item.member ? "all" : item.member))
                      }
                      type="button"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dot)} />
                        <p className="truncate text-[11px] font-semibold uppercase tracking-wide">
                          {meta.label} <span className="hidden sm:inline">· {meta.role}</span>
                        </p>
                      </div>
                      <p className="mt-1 truncate text-xs font-bold tabular-nums text-slate-950 sm:text-base">
                        {currency(item.amount)}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-slate-600 sm:text-xs">
                        {item.count} khoản · {item.percent}%
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact Filter Toolbar */}
            <div className="grid grid-cols-2 gap-2 lg:flex">
              <div className="relative col-span-2 lg:min-w-[180px] lg:flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <Icon className="h-4 w-4" name="search" />
                </span>
                <input
                  className={cn(inputClass(), "w-full pl-9")}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Tìm ghi chú, danh mục..."
                  type="search"
                  value={query}
                />
              </div>

              <select
                aria-label="Lọc theo danh mục"
                className={cn(inputClass(), "w-full lg:w-40 lg:shrink-0")}
                onChange={(event) => setCategoryFilter(event.target.value as Category | "all")}
                value={categoryFilter}
              >
                <option value="all">Tất cả danh mục</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Lọc theo người đóng góp"
                className={cn(inputClass(), "w-full lg:w-40 lg:shrink-0")}
                onChange={(event) => setMemberFilter(event.target.value as FamilyMember | "all")}
                value={memberFilter}
              >
                <option value="all">Tất cả thành viên</option>
                {familyMembers.map((member) => (
                  <option key={member} value={member}>
                    {memberMeta[member].label} - {memberMeta[member].role}
                  </option>
                ))}
              </select>
            </div>

            {selectedIncomes.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                <p className="text-xs font-medium text-emerald-950 sm:text-sm">
                  Đã chọn <span className="font-bold">{selectedIncomes.length}</span> khoản thu
                </p>
                <p className="text-xs font-bold text-emerald-800 sm:text-sm">
                  Tổng: +{currency(selectedTotal)}
                </p>
              </div>
            ) : null}
          </div>

          {/* Desktop Compact Table (md+) */}
          <div className="hidden max-h-[28rem] overflow-auto md:block xl:min-h-0 xl:max-h-none xl:flex-1">
            <table className="w-full min-w-[680px] table-fixed border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 shadow-sm">
                <tr>
                  <th className="w-10 px-3 py-2">
                    <input
                      aria-label="Chọn tất cả"
                      checked={allVisibleSelected}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      disabled={isLoading || filteredIncomeIds.length === 0}
                      onChange={toggleSelectAllVisible}
                      ref={(input) => {
                        if (input) {
                          input.indeterminate = someVisibleSelected;
                        }
                      }}
                      type="checkbox"
                    />
                  </th>
                  <th className="w-28 px-3 py-2 font-semibold">Ngày</th>
                  <th className="w-36 px-3 py-2 font-semibold">Danh mục</th>
                  <th className="w-24 px-3 py-2 font-semibold">Người</th>
                  <th className="px-3 py-2 font-semibold">Ghi chú</th>
                  <th className="w-36 px-3 py-2 text-right font-semibold">Số tiền</th>
                  <th className="w-24 px-3 py-2 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={7}>
                      Đang tải thu nhập...
                    </td>
                  </tr>
                ) : null}
                {!isLoading && error ? (
                  <tr>
                    <td className="px-4 py-10 text-center text-sm text-rose-600" colSpan={7}>
                      {error}
                    </td>
                  </tr>
                ) : null}
                {!isLoading && !error
                  ? filteredIncomes.map((income) => {
                      const meta = getCategoryMeta(income.category);
                      const member = memberMeta[income.member];
                      const isSelected = selectedIds.includes(income.id);

                      return (
                        <tr
                          className={cn(
                            "bg-white transition hover:bg-emerald-50/40",
                            isSelected && "bg-emerald-50/60",
                          )}
                          key={income.id}
                        >
                          <td className="px-3 py-1.5">
                            <input
                              aria-label={`Chọn khoản thu ${income.id}`}
                              checked={isSelected}
                              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                              onChange={() => toggleSelectIncome(income.id)}
                              type="checkbox"
                            />
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 text-xs font-medium text-slate-700 sm:text-sm">
                            {dateLabel(income.date)}
                          </td>
                          <td className="px-3 py-1.5">
                            <Badge className={cn("max-w-full", meta.badge)}>
                              <Icon className="h-3.5 w-3.5 shrink-0" name={meta.icon} />
                              <span className="truncate">{meta.label}</span>
                            </Badge>
                          </td>
                          <td className="px-3 py-1.5">
                            <Badge className={member.badge}>
                              <span className={cn("h-2 w-2 rounded-full", member.dot)} />
                              {member.label}
                            </Badge>
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">
                            <div className="truncate text-sm text-slate-800" title={income.note}>
                              {income.note}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 text-right font-bold tabular-nums text-emerald-700">
                            +{currency(income.amount)}
                          </td>
                          <td className="px-3 py-1.5">
                            <div className="flex justify-end gap-1.5">
                              <IconButton label="Sửa khoản thu" onClick={() => openEditDialog(income)}>
                                <Icon className="h-4 w-4" name="edit" />
                              </IconButton>
                              <IconButton
                                label="Xóa khoản thu"
                                onClick={() => setPendingDelete(income)}
                                tone="danger"
                              >
                                <Icon className="h-4 w-4" name="trash" />
                              </IconButton>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  : null}
                {!isLoading && !error && filteredIncomes.length === 0 ? (
                  <tr>
                    <td className="px-4 py-10 text-center text-sm text-slate-500" colSpan={7}>
                      Không tìm thấy khoản thu phù hợp.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          {/* Mobile Grouped-by-Day Card List (< 768px) */}
          <div className="space-y-3 p-3 md:hidden">
            {isLoading ? (
              <p className="py-6 text-center text-sm text-slate-500">Đang tải thu nhập...</p>
            ) : error ? (
              <p className="py-6 text-center text-sm text-rose-600">{error}</p>
            ) : incomesByDay.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Không tìm thấy khoản thu phù hợp.</p>
            ) : (
              incomesByDay.map(({ day, items, total }) => (
                <section key={day}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">
                    <span>
                      {day === today ? "Hôm nay · " : ""}
                      {formatDisplayDate(day)}
                    </span>
                    <span className="font-bold tabular-nums text-emerald-700">+{currency(total)}</span>
                  </div>
                  <div className="space-y-2">
                    {items.map((income) => {
                      const meta = getCategoryMeta(income.category);
                      const member = memberMeta[income.member];
                      return (
                        <div
                          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5"
                          key={income.id}
                        >
                          <input
                            aria-label={`Chọn khoản thu ${income.id}`}
                            checked={selectedIds.includes(income.id)}
                            className="h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            onChange={() => toggleSelectIncome(income.id)}
                            type="checkbox"
                          />
                          <span
                            className={cn(
                              "grid h-9 w-9 shrink-0 place-items-center rounded-lg ring-1 ring-inset",
                              meta.badge,
                            )}
                          >
                            <Icon className="h-4 w-4" name={meta.icon} />
                          </span>
                          <button
                            className="min-w-0 flex-1 text-left"
                            onClick={() => openEditDialog(income)}
                            type="button"
                          >
                            <span
                              className="block truncate text-sm font-semibold text-slate-900"
                              title={income.note}
                            >
                              {income.note || meta.label}
                            </span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                              <span className="truncate">{meta.label}</span>
                              <span>·</span>
                              <span
                                className={cn(
                                  "inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset",
                                  member.badge,
                                )}
                              >
                                {member.label}
                              </span>
                            </span>
                          </button>
                          <p className="shrink-0 text-sm font-bold tabular-nums text-emerald-700">
                            +{currency(income.amount)}
                          </p>
                          <IconButton
                            label="Xóa khoản thu"
                            onClick={() => setPendingDelete(income)}
                            tone="danger"
                          >
                            <Icon className="h-4 w-4" name="trash" />
                          </IconButton>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        </Card>

        {/* Right Column: Income Breakdown Donut */}
        <Card className="p-4 sm:p-5 xl:min-h-0 xl:overflow-auto">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-950 sm:text-xl">Phân bổ nguồn thu</h2>
              <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">Tỷ trọng thu nhập theo danh mục.</p>
            </div>
            <Badge className="shrink-0 bg-slate-100 text-slate-700 ring-slate-200">
              {monthLabel(selectedMonth)}
            </Badge>
          </div>
          <IncomeDonut categoryMeta={categoryMeta} data={incomeByCategory} total={totalIncome} />
        </Card>
      </div>

      {/* Add / Edit Income Modal (Bottom Sheet on Mobile, Compact Modal on Desktop) */}
      <Dialog
        description="Nhập số tiền, người đóng góp, danh mục và ngày nhận."
        icon={editingId ? "edit" : "banknote"}
        onClose={closeFormDialog}
        open={isFormOpen}
        title={editingId ? "Sửa khoản thu" : "Thêm khoản thu"}
        tone={editingId ? "edit" : "create"}
      >
        <form className="grid gap-4" onSubmit={handleSubmit}>
          <fieldset className="grid gap-4 disabled:opacity-70" disabled={isSaving}>
            {/* Money input with live vi-VN formatting & autoFocus */}
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-3.5 shadow-sm shadow-emerald-100/40">
              <label className="grid gap-2 text-sm font-medium text-emerald-900" htmlFor="income-amount">
                <span className="flex items-center gap-1.5">
                  <Icon className="h-4 w-4 text-emerald-600" name="banknote" />
                  Số tiền
                </span>
                <div className="relative">
                  <input
                    autoFocus
                    className={cn(
                      inputClass(),
                      "h-12 w-full border-emerald-200 bg-white pr-10 text-lg font-bold tabular-nums text-slate-950 focus:border-emerald-500 focus:ring-emerald-100",
                    )}
                    id="income-amount"
                    inputMode="numeric"
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        amount: parseAmountInput(event.target.value),
                      }))
                    }
                    placeholder="Ví dụ: 15.000.000"
                    ref={amountInputRef}
                    required
                    type="text"
                    value={formatAmountInput(form.amount)}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-bold text-emerald-700">
                    đ
                  </span>
                </div>
              </label>
              <div className="mt-2">
                <AmountQuickActions
                  onChange={(amount) => setForm((current) => ({ ...current, amount }))}
                  value={form.amount}
                />
              </div>
              {amountInWords ? (
                <p className="mt-2 text-xs font-semibold capitalize text-emerald-700">{amountInWords}</p>
              ) : null}
            </div>

            {/* Member Radio Pills */}
            <div className="grid gap-1.5">
              <span className="text-sm font-medium text-slate-700">Người đóng góp</span>
              <div aria-label="Người đóng góp" className="grid grid-cols-3 gap-2" role="radiogroup">
                {familyMembers.map((member) => {
                  const meta = memberMeta[member];
                  const selected = form.member === member;

                  return (
                    <button
                      aria-checked={selected}
                      className={cn(
                        "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3 text-sm font-bold transition focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-1",
                        meta.badge,
                        selected ? "ring-2 ring-slate-900/20 ring-offset-1" : "opacity-80 hover:opacity-100",
                      )}
                      disabled={isSaving}
                      key={member}
                      onClick={() => setForm((current) => ({ ...current, member }))}
                      role="radio"
                      type="button"
                    >
                      <span className={cn("h-2 w-2 rounded-full", meta.dot)} />
                      <span>
                        {meta.label} <span className="hidden sm:inline">({meta.role})</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Radio Pills */}
            <div className="grid gap-1.5 text-sm font-medium text-slate-700">
              <span className="flex h-5 items-center gap-2">
                Danh mục
                <Badge className={cn("normal-case", getCategoryMeta(form.category).badge)}>
                  <Icon className="h-3 w-3" name={getCategoryMeta(form.category).icon} />
                  {getCategoryMeta(form.category).label}
                </Badge>
              </span>
              <div aria-label="Danh mục" className="flex flex-wrap gap-2" role="radiogroup">
                {categories.map((category) => (
                  <button
                    aria-checked={form.category === category.id}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-semibold ring-1 ring-inset transition",
                      category.badge,
                      form.category === category.id && "ring-2 ring-slate-800",
                    )}
                    key={category.id}
                    onClick={() => setForm((current) => ({ ...current, category: category.id }))}
                    role="radio"
                    type="button"
                  >
                    <Icon className="h-3.5 w-3.5" name={category.icon} />
                    {category.label}
                  </button>
                ))}
                {canManageCategories ? (
                  <IconButton label="Quản lý danh mục" onClick={openCategoryDialog}>
                    <Icon className="h-4 w-4" name="edit" />
                  </IconButton>
                ) : null}
              </div>
            </div>

            {/* Date Received */}
            <Field id="income-date" label="Ngày nhận">
              <DateField
                className={cn(inputClass(), "w-full min-w-0")}
                id="income-date"
                onChange={(next) => setForm((current) => ({ ...current, date: next }))}
                required
                value={form.date}
              />
            </Field>

            {/* Note + Quick Suggestions */}
            <div className="grid gap-1.5">
              <Field id="income-note" label="Ghi chú">
                <input
                  className={cn(inputClass(), "w-full")}
                  id="income-note"
                  onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
                  placeholder="Ví dụ: Lương tháng, thưởng quý, cổ tức..."
                  type="text"
                  value={form.note}
                />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {["Lương tháng", "Thưởng", "Làm thêm", "Cổ tức"].map((suggestion) => (
                  <button
                    className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-200"
                    key={suggestion}
                    onClick={() => setForm((current) => ({ ...current, note: suggestion }))}
                    type="button"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>

          {form.amount && Number(form.amount) > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tóm tắt</span>
              <span className="text-sm font-bold text-emerald-700">+{currency(Number(form.amount))}</span>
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

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button
              className="w-full sm:w-fit"
              disabled={isSaving}
              onClick={closeFormDialog}
              variant="secondary"
            >
              Hủy
            </Button>
            <Button
              className="w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-fit"
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Thêm khoản thu"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Manage Income Categories Modal */}
      {canManageCategories ? (
        <Dialog
          description="Thêm danh mục thu nhập mới hoặc sửa tên danh mục đang có."
          icon="edit"
          onClose={() => setIsCategoryDialogOpen(false)}
          open={isCategoryDialogOpen}
          title="Quản lý danh mục thu nhập"
          tone="edit"
        >
          <form className="grid gap-4" onSubmit={handleCategorySubmit}>
            <Field id="category-label" label={editingCategoryId ? "Tên danh mục mới" : "Thêm danh mục"}>
              <input
                className={cn(inputClass(), "w-full")}
                id="category-label"
                maxLength={40}
                onChange={(event) => setCategoryDraft(event.target.value)}
                placeholder="Ví dụ: Làm thêm, Cổ tức..."
                required
                type="text"
                value={categoryDraft}
              />
            </Field>
            {categoryError ? <p className="text-sm font-semibold text-rose-600">{categoryError}</p> : null}
            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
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
              <Button
                className="w-full bg-emerald-600 text-white hover:bg-emerald-700 sm:w-fit"
                disabled={isSaving}
                type="submit"
              >
                {isSaving ? "Đang lưu..." : editingCategoryId ? "Lưu danh mục" : "Thêm danh mục"}
              </Button>
            </div>
          </form>

          <div className="mt-4 max-h-60 space-y-2 overflow-y-auto">
            {categories.map((category) => (
              <div
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 p-2.5"
                key={category.id}
              >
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

      {/* Confirm Delete Modal */}
      <Dialog
        description={
          pendingDelete
            ? `Khoản thu "${pendingDelete.note}" (${currency(pendingDelete.amount)}) sẽ được xóa khỏi danh sách.`
            : "Xác nhận xóa khoản thu."
        }
        icon="trash"
        onClose={() => setPendingDelete(null)}
        open={Boolean(pendingDelete)}
        title="Xóa khoản thu?"
      >
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button
            className="w-full sm:w-fit"
            disabled={isSaving}
            onClick={() => setPendingDelete(null)}
            variant="secondary"
          >
            Hủy
          </Button>
          <Button className="w-full sm:w-fit" disabled={isSaving} onClick={confirmDelete} variant="danger">
            {isSaving ? "Đang xóa..." : "Xóa khoản thu"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
