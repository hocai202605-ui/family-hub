"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { readMoney } from "@/app/utils/read-money";
import { vietnamToday } from "@/lib/vietnam-date";
import { PRIVATE_GOLD_DISCOUNT } from "@/lib/gold-pricing";
import { formatDisplayDate, parseDisplayDate } from "@/lib/display-date";
import { DateField } from "./date-field";
import { Icon, IconName } from "./icons";
import { assetInvestmentCost, assetInvestmentPnl, assetPresentValue } from "@/lib/investment-value";
import { MonthlyAssetHistory } from "./monthly-asset-history";

type AssetType =
  | "GOLD"
  | "STOCK"
  | "SAVING"
  | "REAL_ESTATE"
  | "CRYPTO"
  | "DEBT"
  | "LOAN"
  | "OTHER"
  | "FUND_DCDS"
  | "FUND_ETF_VN30"
  | "DEBT_INTEREST"
  | "OVERDRAFT_REPAY"
  | "CAKE_BONUS"
  | "COMMISSION";
type FamilyMember = "CK" | "VK" | "CON";

type TabKey = "overview" | "gold" | "stock" | "saving" | "fund" | "crypto" | "debt" | "other";

const ASSET_TYPES: AssetType[] = [
  "GOLD",
  "STOCK",
  "SAVING",
  "FUND_DCDS",
  "FUND_ETF_VN30",
  "REAL_ESTATE",
  "CRYPTO",
  "DEBT",
  "DEBT_INTEREST",
  "LOAN",
  "OTHER",
  "OVERDRAFT_REPAY",
  "CAKE_BONUS",
  "COMMISSION",
];

const TAB_ASSET_MAP: Record<Exclude<TabKey, "overview">, AssetType[]> = {
  gold: ["GOLD"],
  stock: ["STOCK"],
  saving: ["SAVING"],
  fund: ["FUND_DCDS", "FUND_ETF_VN30"],
  crypto: ["CRYPTO"],
  debt: ["DEBT", "DEBT_INTEREST", "LOAN"],
  other: ["REAL_ESTATE", "OTHER", "OVERDRAFT_REPAY", "CAKE_BONUS", "COMMISSION"],
};

const ZERO_PNL_TYPES: AssetType[] = ["DEBT", "LOAN", "DEBT_INTEREST", "OVERDRAFT_REPAY"];
const FUND_DEFAULT_NAMES: Partial<Record<AssetType, string>> = {
  FUND_DCDS: "CCQ CP DCDS",
  FUND_ETF_VN30: "CCQ ETF VN30",
};

function isFundType(type: AssetType) {
  return type === "FUND_DCDS" || type === "FUND_ETF_VN30";
}

function usesQuantityPresets(type: AssetType) {
  return type === "GOLD" || isFundType(type);
}

const QUANTITY_PRESETS = ["0.5", "1", "2", "3", "4", "5"] as const;
const GOLD_PRICE_PAIR = "__gold_price_pair__";

/** Canonical stored value uses JS decimal (14000000, 0.5). Display is vi-VN: 14.000.000 / 0,5. */
function parseStoredNumber(canonical: string) {
  const trimmed = canonical.trim();
  if (!trimmed) return NaN;
  return Number(trimmed);
}

function canonicalizeNumberInput(value: string) {
  const cleaned = String(value).replace(/[^\d.,]/g, "");
  if (!cleaned) return "";

  const lastComma = cleaned.lastIndexOf(",");
  if (lastComma >= 0) {
    const intPart = cleaned.slice(0, lastComma).replace(/[.,]/g, "");
    const frac = cleaned.slice(lastComma + 1).replace(/\D/g, "");
    if (cleaned.endsWith(",")) return intPart ? `${intPart}.` : "";
    return frac ? `${intPart}.${frac}` : intPart;
  }

  // In vi-VN the dot is a thousand separator, never a decimal.
  return cleaned.replace(/\./g, "");
}

/** Quantity uses `.` as the decimal point (10.56), not vi-VN comma. */
function canonicalizeQuantityInput(value: string) {
  const cleaned = String(value).replace(/,/g, ".").replace(/[^\d.]/g, "");
  if (!cleaned) return "";
  const dot = cleaned.indexOf(".");
  if (dot < 0) return cleaned;
  return `${cleaned.slice(0, dot + 1)}${cleaned.slice(dot + 1).replace(/\./g, "")}`;
}

function formatNumberInput(canonical: string) {
  if (!canonical) return "";
  const hasTrailingDecimal = canonical.endsWith(".");
  const [intPart, frac] = canonical.split(".");
  const formattedInt = new Intl.NumberFormat("vi-VN").format(Number(intPart || "0"));
  if (hasTrailingDecimal) return `${formattedInt},`;
  if (frac != null && canonical.includes(".")) return `${formattedInt},${frac}`;
  return formattedInt;
}

function isAllowedUnitQuantity(value: number) {
  if (!Number.isFinite(value) || value <= 0) return false;
  if (value === 0.5) return true;
  return Number.isInteger(value);
}

function isZeroPnlType(type: AssetType) {
  return ZERO_PNL_TYPES.includes(type);
}

function effectiveUnitPrice(item: { type: AssetType; purchasePrice: number; currentPrice: number }) {
  return item.currentPrice > 0 ? item.currentPrice : item.purchasePrice;
}

function assetCostValue(item: Investment) {
  return assetInvestmentCost(item);
}

function formatQuantity(value: number) {
  return value.toLocaleString("en-US", { maximumFractionDigits: 6, useGrouping: false });
}

function formatQtyVi(value: number) {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(value);
}

function normalizeStockSymbol(value: string) {
  return value.trim().toUpperCase();
}

async function readJsonResponse(response: Response) {
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}

type Investment = {
  id: number;
  name: string;
  type: AssetType;
  quantity: number;
  purchasePrice: number;
  currentPrice: number;
  interestRate?: number | null;
  term?: string | null;
  member: FamilyMember;
  note: string;
  date: string;
};

type StockSymbol = {
  id: number;
  symbol: string;
};

type InvestmentForm = {
  name: string;
  type: AssetType;
  quantity: string;
  purchasePrice: string;
  currentPrice: string;
  interestRate: string;
  term: string;
  member: FamilyMember;
  note: string;
  date: string;
};

function createEmptyForm(defaultType: AssetType = "GOLD"): InvestmentForm {
  return {
    name: FUND_DEFAULT_NAMES[defaultType] ?? "",
    type: defaultType,
    quantity: "1",
    purchasePrice: "",
    currentPrice: "",
    interestRate: "",
    term: "",
    member: "CK",
    note: "",
    date: vietnamToday(),
  };
}

function defaultTypeForTab(tab: TabKey): AssetType {
  switch (tab) {
    case "gold": return "GOLD";
    case "stock": return "STOCK";
    case "saving": return "SAVING";
    case "fund": return "FUND_DCDS";
    case "debt": return "DEBT";
    case "other": return "REAL_ESTATE";
    default: return "GOLD";
  }
}

const assetMeta: Record<AssetType, { label: string; icon: IconName; chart: string; badge: string }> = {
  GOLD: { label: "Vàng", icon: "sparkles", chart: "#eab308", badge: "bg-yellow-50 text-yellow-700 ring-yellow-100" },
  STOCK: { label: "Chứng khoán", icon: "trendingUp", chart: "#3b82f6", badge: "bg-blue-50 text-blue-700 ring-blue-100" },
  SAVING: { label: "Sổ tiết kiệm", icon: "wallet", chart: "#10b981", badge: "bg-emerald-50 text-emerald-700 ring-emerald-100" },
  FUND_DCDS: { label: "CCQ CP DCDS", icon: "briefcase", chart: "#6366f1", badge: "bg-indigo-50 text-indigo-700 ring-indigo-100" },
  FUND_ETF_VN30: { label: "CCQ ETF VN30", icon: "barChart", chart: "#14b8a6", badge: "bg-teal-50 text-teal-700 ring-teal-100" },
  REAL_ESTATE: { label: "Bất động sản", icon: "home", chart: "#f97316", badge: "bg-orange-50 text-orange-700 ring-orange-100" },
  CRYPTO: { label: "Crypto", icon: "banknote", chart: "#a855f7", badge: "bg-purple-50 text-purple-700 ring-purple-100" },
  DEBT: { label: "Nợ", icon: "trendingDown", chart: "#f43f5e", badge: "bg-rose-50 text-rose-700 ring-rose-100" },
  DEBT_INTEREST: { label: "Trả nợ lãi vay", icon: "trendingDown", chart: "#be123c", badge: "bg-rose-50 text-rose-800 ring-rose-100" },
  LOAN: { label: "Cho vay", icon: "trendingUp", chart: "#0ea5e9", badge: "bg-sky-50 text-sky-700 ring-sky-100" },
  OTHER: { label: "Khác", icon: "target", chart: "#64748b", badge: "bg-slate-50 text-slate-700 ring-slate-100" },
  OVERDRAFT_REPAY: { label: "Trả nợ Thấu Chi", icon: "trendingDown", chart: "#dc2626", badge: "bg-red-50 text-red-700 ring-red-100" },
  CAKE_BONUS: { label: "Thưởng CAKE", icon: "sparkles", chart: "#f59e0b", badge: "bg-amber-50 text-amber-700 ring-amber-100" },
  COMMISSION: { label: "Hoa hồng", icon: "banknote", chart: "#22c55e", badge: "bg-green-50 text-green-700 ring-green-100" },
};

const familyMembers: FamilyMember[] = ["CK", "VK", "CON"];

const memberMeta: Record<FamilyMember, { label: string; role: string; badge: string; dot: string }> = {
  CK: { label: "CK", role: "Chồng", badge: "bg-blue-50 text-blue-700 ring-blue-100", dot: "bg-blue-500" },
  VK: { label: "VK", role: "Vợ", badge: "bg-pink-50 text-pink-700 ring-pink-100", dot: "bg-pink-500" },
  CON: { label: "CON", role: "Con", badge: "bg-lime-50 text-lime-700 ring-lime-100", dot: "bg-lime-500" },
};

const tabMeta: Record<TabKey, { label: string; icon: IconName; color: string; badge: string; iconColor: string }> = {
  overview: { label: "Tổng quan", icon: "barChart", color: "purple", badge: "bg-purple-50 text-purple-700 ring-purple-200 hover:bg-purple-100", iconColor: "text-purple-500" },
  gold: { label: "Vàng", icon: "sparkles", color: "yellow", badge: "bg-yellow-50 text-yellow-700 ring-yellow-200 hover:bg-yellow-100", iconColor: "text-yellow-500" },
  stock: { label: "Chứng khoán", icon: "trendingUp", color: "blue", badge: "bg-blue-50 text-blue-700 ring-blue-200 hover:bg-blue-100", iconColor: "text-blue-500" },
  saving: { label: "Tiết kiệm", icon: "wallet", color: "emerald", badge: "bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100", iconColor: "text-emerald-500" },
  fund: { label: "Chứng chỉ quỹ", icon: "briefcase", color: "indigo", badge: "bg-indigo-50 text-indigo-700 ring-indigo-200 hover:bg-indigo-100", iconColor: "text-indigo-500" },
  crypto: { label: "Bitcoin", icon: "bitcoin", color: "orange", badge: "bg-orange-50 text-orange-700 ring-orange-200 hover:bg-orange-100", iconColor: "text-orange-500" },
  debt: { label: "Nợ & Cho vay", icon: "trendingDown", color: "rose", badge: "bg-rose-50 text-rose-700 ring-rose-200 hover:bg-rose-100", iconColor: "text-rose-500" },
  other: { label: "Khác", icon: "target", color: "slate", badge: "bg-slate-100 text-slate-700 ring-slate-200 hover:bg-slate-200", iconColor: "text-slate-500" },
};

const TAB_KEYS: TabKey[] = ["overview", "gold", "stock", "saving", "fund", "crypto", "debt", "other"];

// ─── Shared UI primitives ───────────────────────────────────────────────────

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

function formatShortCurrency(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    const v = abs / 1_000_000_000;
    return sign + (v >= 10 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, "")) + "B";
  }
  if (abs >= 1_000_000) {
    const v = abs / 1_000_000;
    return sign + (v >= 100 ? v.toFixed(0) : v.toFixed(0)) + "M";
  }
  if (abs >= 1_000) return sign + (abs / 1_000).toFixed(0) + "K";
  return value.toString();
}

function dateLabel(date: string) {
  return formatDisplayDate(date);
}

function savingMaturityLabel(depositDate: string, term?: string | null) {
  const date = parseDisplayDate(depositDate);
  const months = Number(term);
  if (!date || !Number.isSafeInteger(months) || months < 1) return "—";

  const [year, month, day] = date.split("-").map(Number);
  const maturity = new Date(Date.UTC(year, month + months, 0));
  if (!Number.isFinite(maturity.getTime()) || maturity.getUTCFullYear() > 9999) return "—";

  // If the target month is shorter, use its last day.
  maturity.setUTCDate(Math.min(day, maturity.getUTCDate()));
  return dateLabel(maturity.toISOString().slice(0, 10));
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
  variant?: "primary" | "secondary" | "danger" | "outline";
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
        variant === "outline" && "border-2 border-emerald-500 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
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

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <label className="grid gap-2 text-sm font-medium text-slate-700" htmlFor={id}>
      {label}
      {children}
    </label>
  );
}

function inputClass() {
  return "h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";
}

function QuantityCombobox({
  id,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  return (
    <div className="relative" ref={rootRef}>
      <input
        className={cn(inputClass(), "w-full pr-10")}
        id={id}
        inputMode="decimal"
        onChange={(event) => onChange(canonicalizeQuantityInput(event.target.value))}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        required
        value={value}
      />
      <button
        aria-label="Chọn số lượng"
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-slate-500 hover:text-slate-950"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <Icon className={cn("h-4 w-4 transition", open && "rotate-90")} name="chevronRight" />
      </button>
      {open ? (
        <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg">
          {QUANTITY_PRESETS.map((preset) => (
            <li key={preset}>
              <button
                className={cn(
                  "flex w-full px-3 py-2 text-left text-sm hover:bg-emerald-50",
                  value === preset ? "font-semibold text-emerald-700" : "text-slate-800",
                )}
                onClick={() => {
                  onChange(preset);
                  setOpen(false);
                }}
                type="button"
              >
                {preset}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Dialog({ open, title, description, children, onClose }: { open: boolean; title: string; description?: string; children: ReactNode; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/40 px-4 py-6" role="presentation">
      <div className="flex min-h-full items-center justify-center">
        <div aria-modal="true" className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl" role="dialog">
          <div className="sticky top-0 z-10 flex items-start justify-between gap-4 rounded-t-lg border-b border-slate-100 bg-white p-5">
            <div>
              <h2 className="text-xl font-semibold text-slate-950">{title}</h2>
              {description ? <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p> : null}
            </div>
            <IconButton label="Đóng" onClick={onClose}>
              <Icon className="h-4 w-4" name="x" />
            </IconButton>
          </div>
          <div className="p-5">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

function InvestmentDonut({
  data,
  total,
}: {
  data: Array<{ type: AssetType; amount: number; quantity?: number }>;
  total: number;
}) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const sumOfAmounts = data.reduce((sum, item) => sum + item.amount, 0);
  const totalQuantity = data.reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  const allFund = data.length > 0 && data.every((item) => isFundType(item.type));
  let offset = 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr] lg:items-center">
      <div className="relative mx-auto h-56 w-56">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180">
          <circle cx="90" cy="90" fill="none" r={radius} stroke="#f1f5f9" strokeWidth="22" />
          {data.map((item) => {
            const length = sumOfAmounts > 0 ? (item.amount / sumOfAmounts) * circumference : 0;
            const meta = assetMeta[item.type];
            const segment = (
              <circle
                cx="90"
                cy="90"
                fill="none"
                key={item.type}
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
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tài sản ròng</p>
            <p className="mt-1 text-sm font-bold text-slate-950">{currency(total)}</p>
            {allFund && totalQuantity > 0 ? (
              <p className="mt-0.5 text-[11px] font-semibold text-indigo-700">{formatQtyVi(totalQuantity)} CCQ</p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {data.map((item) => {
          const percent = sumOfAmounts ? Math.round((item.amount / sumOfAmounts) * 100) : 0;
          const meta = assetMeta[item.type];
          const qtyHint =
            item.quantity && item.quantity > 0
              ? isFundType(item.type)
                ? `${formatQtyVi(item.quantity)} CCQ`
                : item.type === "GOLD"
                  ? `${formatQtyVi(item.quantity)} chỉ`
                  : null
              : null;
          return (
            <div key={item.type}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-2 font-medium text-slate-800">
                  <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: meta.chart }} />
                  {meta.label}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700">{formatShortCurrency(item.amount)}</span>
                  {qtyHint ? (
                    <>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-600">{qtyHint}</span>
                    </>
                  ) : null}
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500">{percent}%</span>
                </div>
              </div>
              <div className={cn("mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100")}>
                <div className="h-full rounded-full transition-all" style={{ width: `${percent}%`, backgroundColor: meta.chart }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type AllocationItem = { key: string; label: string; color: string; tab: Exclude<TabKey, "overview">; value: number };

function OverviewAllocation({ investments, totalAssets, onNavigate }: { investments: Investment[]; totalAssets: number; onNavigate: (tab: Exclude<TabKey, "overview">) => void }) {
  const [active, setActive] = useState<string | null>(null);
  const pointerType = useRef("");
  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (navigationTimer.current) clearTimeout(navigationTimer.current); }, []);

  const definitions: Array<{ key: string; label: string; color: string; tab: Exclude<TabKey, "overview">; types: AssetType[] }> = [
    { key: "gold", label: "Vàng", color: "#F59E0B", tab: "gold", types: ["GOLD"] },
    { key: "saving", label: "Sổ tiết kiệm", color: "#10B981", tab: "saving", types: ["SAVING"] },
    { key: "dcds", label: "CCQ CP DCDS", color: "#6366F1", tab: "fund", types: ["FUND_DCDS"] },
    { key: "etf", label: "CCQ ETF VN30", color: "#14B8A6", tab: "fund", types: ["FUND_ETF_VN30"] },
    { key: "stock", label: "Chứng khoán", color: "#3B82F6", tab: "stock", types: ["STOCK"] },
    { key: "loan", label: "Cho vay", color: "#0EA5E9", tab: "debt", types: ["LOAN"] },
    { key: "crypto", label: "Bitcoin / Crypto", color: "#F97316", tab: "crypto", types: ["CRYPTO"] },
    { key: "other", label: "Khác", color: "#64748B", tab: "other", types: ["REAL_ESTATE", "OTHER", "OVERDRAFT_REPAY", "CAKE_BONUS", "COMMISSION"] },
    { key: "debt", label: "Nợ", color: "#E11D48", tab: "debt", types: ["DEBT", "DEBT_INTEREST"] },
  ];
  const items: AllocationItem[] = definitions.flatMap(({ types, ...definition }) => {
    const matching = investments.filter((item) => types.includes(item.type));
    return matching.length ? [{ ...definition, value: matching.reduce((sum, item) => sum + assetPresentValue(item), 0) }] : [];
  });
  const positiveTotal = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const percent = (item: AllocationItem) => positiveTotal ? Math.max(0, item.value) / positiveTotal * 100 : 0;
  const selected = items.find((item) => item.key === active);
  const circumference = 2 * Math.PI * 64;
  let offset = 0;

  function openSlice(item: AllocationItem) {
    if (navigationTimer.current) clearTimeout(navigationTimer.current);
    if (pointerType.current === "touch") {
      setActive(item.key);
      navigationTimer.current = setTimeout(() => onNavigate(item.tab), 1200);
    } else {
      onNavigate(item.tab);
    }
    pointerType.current = "";
  }

  return <>
    <div className="mb-3 md:hidden">
      <div className="relative mx-auto h-36 w-36">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 180 180" aria-label="Phân bổ tài sản theo loại">
          <circle cx="90" cy="90" fill="none" r="64" stroke="#f1f5f9" strokeWidth="22" />
          {items.filter((item) => item.value > 0).map((item) => {
            const length = item.value / positiveTotal * circumference;
            const start = offset;
            offset += length;
            return <circle aria-label={`${item.label}: ${currency(item.value)}, ${percent(item).toFixed(1)}%`} className="cursor-pointer focus:outline-none" cx="90" cy="90" fill="none" key={item.key} onBlur={() => setActive(null)} onClick={() => openSlice(item)} onFocus={() => setActive(item.key)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openSlice(item); } }} onPointerEnter={(event) => { if (event.pointerType === "mouse") setActive(item.key); }} onPointerLeave={(event) => { if (event.pointerType === "mouse") setActive(null); }} onPointerDown={(event) => { pointerType.current = event.pointerType; }} r="64" role="button" stroke={item.color} strokeDasharray={`${length} ${circumference}`} strokeDashoffset={-start} strokeWidth="22" tabIndex={0} />;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center"><span className="text-[10px] font-medium text-slate-500">Tài sản ròng</span><strong className="max-w-full break-words text-xs text-slate-950">{currency(totalAssets)}</strong></div>
      </div>
      {selected && <p className="mt-2 rounded-md bg-slate-800 px-2 py-1 text-center text-xs font-medium text-white" role="status">{selected.label}: {currency(selected.value)} · {percent(selected).toFixed(1)}%</p>}
    </div>
    <div className="space-y-3">
      {items.map((item) => <button className="block w-full text-left" key={item.key} onClick={() => onNavigate(item.tab)} type="button">
        <div className="flex justify-between gap-2 text-sm"><span className="flex min-w-0 items-center gap-2 font-medium"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</span><span className="shrink-0">{currency(item.value)} · {percent(item).toFixed(1)}%</span></div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${percent(item)}%`, backgroundColor: item.color }} /></div>
      </button>)}
      {!items.length && <p className="text-sm text-slate-500">Chưa có tài sản.</p>}
      {items.some((item) => item.value < 0) && <p className="text-xs text-slate-500">Tỷ trọng tính trên các nhóm có giá trị dương; tài sản ròng bao gồm các khoản âm.</p>}
    </div>
  </>;
}

// ─── Gold Monthly Chart Component ───────────────────────────────────────────

function GoldMonthlyBarChart({ data }: { data: Investment[] }) {
  // Extract all years from gold data
  const years = Array.from(new Set(data.map(inv => inv.date.substring(0, 4)))).sort((a, b) => b.localeCompare(a));
  const currentYear = new Date().getFullYear().toString();
  const defaultYear = years.includes(currentYear) ? currentYear : (years[0] || currentYear);
  const [selectedYear, setSelectedYear] = useState(defaultYear);

  // Group by month for the selected year
  const monthlyData = useMemo(() => {
    const result = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      quantity: 0,
      cost: 0,
    }));
    
    data.forEach((inv) => {
      if (inv.date.startsWith(selectedYear)) {
        const m = parseInt(inv.date.substring(5, 7), 10);
        if (m >= 1 && m <= 12) {
          result[m - 1].quantity += inv.quantity;
          result[m - 1].cost += inv.quantity * inv.purchasePrice;
        }
      }
    });
    return result;
  }, [data, selectedYear]);

  if (data.length === 0) {
    return <div className="grid h-48 place-items-center text-slate-400 italic">Chưa có giao dịch</div>;
  }

  const maxQty = Math.max(...monthlyData.map((d) => d.quantity)) || 1;
  const maxCost = Math.max(...monthlyData.map((d) => d.cost)) || 1;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between mb-2">
        <div className="flex gap-4 text-xs font-medium">
          <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-yellow-400"/> Số chỉ</div>
          <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-blue-400"/> Tiền vốn</div>
        </div>
        <select 
          className="rounded-md border-slate-200 text-sm py-1 pl-2 pr-6 bg-slate-50"
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
        >
          {years.map(y => <option key={y} value={y}>{y}</option>)}
          {!years.includes(currentYear) && <option value={currentYear}>{currentYear}</option>}
        </select>
      </div>
      
      {/* All 12 months in one row */}
      <div className="relative h-44 w-full pt-4">
        <div className="absolute inset-0 flex flex-col justify-between text-[10px] text-slate-400 pb-6 pointer-events-none opacity-30">
          <div className="border-b border-slate-300 flex-1 relative" />
          <div className="border-b border-slate-300 flex-1 relative" />
          <div className="border-b border-slate-300 flex-1 relative" />
          <div className="flex-1 relative border-b border-slate-300" />
        </div>
        <div className="absolute inset-0 pb-6 flex items-end justify-around gap-0.5 overflow-visible">
          {monthlyData.map((item) => {
            const qtyH = (item.quantity / maxQty) * 100;
            const costH = (item.cost / maxCost) * 100;
            return (
              <div key={item.month} className="group relative flex w-full flex-col items-center justify-end h-full">
                <div className="flex items-end justify-center w-full gap-px h-full">
                  <div 
                    className="w-[8px] sm:w-[10px] rounded-t-sm bg-yellow-400 transition-all group-hover:bg-yellow-500" 
                    style={{ height: `${Math.max(qtyH, item.quantity > 0 ? 2 : 0)}%` }} 
                  />
                  <div 
                    className="w-[8px] sm:w-[10px] rounded-t-sm bg-blue-400 transition-all group-hover:bg-blue-500" 
                    style={{ height: `${Math.max(costH, item.cost > 0 ? 2 : 0)}%` }} 
                  />
                </div>
                <div className="absolute -bottom-5 w-full text-center text-[9px] text-slate-500 font-medium">T{item.month}</div>
                <div className="pointer-events-none absolute -top-12 z-20 hidden whitespace-nowrap rounded-md bg-slate-800 px-3 py-2 text-xs text-white shadow-xl group-hover:block left-1/2 -translate-x-1/2">
                  <p className="font-bold border-b border-slate-600 pb-1 mb-1">Tháng {item.month}/{selectedYear}</p>
                  <div className="flex items-center gap-2"><span className="w-2 h-2 bg-yellow-400 rounded-sm"/> KL: <span className="font-mono font-semibold">{item.quantity} chỉ</span></div>
                  <div className="flex items-center gap-2"><span className="w-2 h-2 bg-blue-400 rounded-sm"/> Tiền: <span className="font-mono font-semibold">{currency(item.cost)}</span></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const ASSET_OVERVIEW_CHARTS = {
  gold: { title: "Tổng quan tài sản vàng", unit: "chỉ", color: assetMeta.GOLD.chart, quantityClass: "text-amber-700" },
  stock: { title: "Tổng quan chứng khoán", unit: "cổ phiếu", color: assetMeta.STOCK.chart, quantityClass: "text-blue-700" },
  fund: { title: "Tổng quan chứng chỉ quỹ", unit: "CCQ", color: assetMeta.FUND_DCDS.chart, quantityClass: "text-indigo-700" },
};

function AssetOverviewDonut({ tab, cost, value, quantity }: { tab: keyof typeof ASSET_OVERVIEW_CHARTS; cost: number; value: number; quantity: number }) {
  const { title, unit, color: baseColor, quantityClass } = ASSET_OVERVIEW_CHARTS[tab];
  const change = value - cost;
  const total = Math.max(cost, value);
  const basePercent = total > 0 ? Math.min(cost, value) / total * 100 : 0;
  const changeColor = change < 0 ? "#f43f5e" : "#10b981";

  return (
    <div className="mb-4 border-b border-slate-100 pb-4">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <div className="mt-3 grid justify-items-center gap-3">
        <div className="relative grid size-40 place-items-center">
          <svg aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 160 160">
            <circle cx="80" cy="80" r="64" fill="none" stroke={total > 0 ? changeColor : "#e2e8f0"} strokeWidth="18" />
            {basePercent > 0 && (
              <circle cx="80" cy="80" r="64" fill="none" stroke={baseColor} strokeWidth="18" pathLength="100" strokeDasharray={`${basePercent} 100`} />
            )}
          </svg>
          <div className="relative text-center">
            <p className="text-xs text-slate-500">Giá trị hiện tại</p>
            <p className="text-sm font-bold text-slate-950">{formatShortCurrency(value)}</p>
            <p className={cn("text-xs font-semibold", quantityClass)}>{formatQtyVi(quantity)} {unit}</p>
          </div>
        </div>
        {total > 0 && (
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ backgroundColor: baseColor }} />{change < 0 ? "Giá trị hiện tại" : "Tổng vốn"}</span>
            {change !== 0 && <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ backgroundColor: changeColor }} />{change < 0 ? "Lỗ" : "Lãi"}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── PnL calculation helper ─────────────────────────────────────────────────

function computePnl(inv: Investment) {
  return assetInvestmentPnl(inv);
}

// ─── Mobile Card component ──────────────────────────────────────────────────

function InvestmentCard({
  inv,
  isSelected,
  showType,
  onToggleSelect,
  onEdit,
  onDelete,
}: {
  inv: Investment;
  isSelected: boolean;
  showType: boolean;
  onToggleSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const meta = assetMeta[inv.type];
  const hidePnl = isZeroPnlType(inv.type);
  const pnl = computePnl(inv);
  const pnlPercent = inv.purchasePrice > 0 ? (pnl / (inv.purchasePrice * inv.quantity)) * 100 : 0;
  const isSaving = inv.type === "SAVING";

  return (
    <div className={cn(
      "rounded-lg border bg-white p-4 shadow-sm transition hover:shadow-md",
      isSelected ? "border-emerald-300 bg-emerald-50/50 ring-1 ring-emerald-200" : "border-slate-200",
    )}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <input
            aria-label={`Chọn ${inv.name}`}
            checked={isSelected}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            onChange={onToggleSelect}
            type="checkbox"
          />
          <div className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg" style={{ backgroundColor: meta.chart + '20', color: meta.chart }}>
            <Icon name={meta.icon} className="h-4 w-4" />
          </div>
          <div>
            <p className="font-bold text-slate-900">{inv.name}</p>
            {showType && <Badge className={cn("mt-1 text-[10px] px-1.5 py-0.5", meta.badge)}>{meta.label}</Badge>}
            <p className="mt-1 text-xs text-slate-500">
              <span className="font-medium">{memberMeta[inv.member].role}</span> · {dateLabel(inv.date)}
            </p>
          </div>
        </div>
        <div className="flex gap-1">
          <IconButton label="Sửa" onClick={onEdit}>
            <Icon className="h-3.5 w-3.5" name="edit" />
          </IconButton>
          <IconButton label="Xóa" onClick={onDelete} tone="danger">
            <Icon className="h-3.5 w-3.5" name="trash" />
          </IconButton>
        </div>
      </div>

      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-sm">
        {isSaving ? (
          <>
            <div className="flex justify-between">
              <span className="text-slate-500">Số tiền gửi</span>
              <span className="font-semibold text-slate-900">{currency(inv.purchasePrice * inv.quantity)}</span>
            </div>
            {inv.interestRate ? (
              <div className="flex justify-between">
                <span className="text-slate-500">Lãi suất</span>
                <span className="font-medium text-slate-700">{inv.interestRate}%/năm{inv.term ? ` · ${inv.term} tháng` : ""}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Ngày đáo hạn dự kiến</span>
              <span className="font-medium text-slate-700">{savingMaturityLabel(inv.date, inv.term)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Lãi dự kiến</span>
              <span className="font-bold text-emerald-600">+{currency(pnl)}</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-between">
              <span className="text-slate-500">SL × Giá mua</span>
              <span className="font-medium text-slate-700">{formatQuantity(inv.quantity)} × {currency(inv.purchasePrice)}</span>
            </div>
            {inv.currentPrice > 0 && !hidePnl && (
              <div className="flex justify-between">
                <span className="text-slate-500">Giá hiện tại</span>
                <span className="font-semibold text-slate-900">{currency(inv.currentPrice)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Tổng vốn</span>
              <span className="font-medium text-slate-700">{currency(inv.purchasePrice * inv.quantity)}</span>
            </div>
            {!hidePnl && (
              <div className="flex justify-between">
                <span className="text-slate-500">Lãi/Lỗ</span>
                <span className={cn("font-bold", pnl >= 0 ? "text-emerald-600" : "text-rose-600")}>
                  {pnl >= 0 ? "+" : ""}{currency(pnl)}
                  <span className="ml-1 text-xs font-semibold">({pnl >= 0 ? "+" : ""}{pnlPercent.toFixed(2)}%)</span>
                </span>
              </div>
            )}
            {hidePnl && (
              <div className="flex justify-between">
                <span className="text-slate-500">Số tiền</span>
                <span className="font-semibold text-slate-900">{currency(inv.currentPrice > 0 ? inv.currentPrice * inv.quantity : inv.purchasePrice * inv.quantity)}</span>
              </div>
            )}
          </>
        )}
      </div>

      {inv.note && (
        <p className="mt-2 truncate text-xs italic text-slate-400">{inv.note}</p>
      )}
    </div>
  );
}

// ─── Main component ─────────────────────────────────────────────────────────

export function InvestmentDashboard() {
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [stockSymbols, setStockSymbols] = useState<StockSymbol[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [viewMode, setViewMode] = useState<"grouped" | "lots">("grouped");
  const [priceDialog, setPriceDialog] = useState(false);
  const [priceName, setPriceName] = useState("");
  const [priceDraft, setPriceDraft] = useState("");
  const [stockQuoteDate, setStockQuoteDate] = useState<string | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceSaving, setPriceSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<InvestmentForm>(createEmptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isStockSymbolDialogOpen, setIsStockSymbolDialogOpen] = useState(false);
  const [stockSymbolDraft, setStockSymbolDraft] = useState("");
  const [editingStockSymbolId, setEditingStockSymbolId] = useState<number | null>(null);
  const [stockSymbolError, setStockSymbolError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Investment | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isStockSymbolSaving, setIsStockSymbolSaving] = useState(false);
  const [isFetchingGold, setIsFetchingGold] = useState(false);
  const [isFetchingCcq, setIsFetchingCcq] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [goldPriceStr, setGoldPriceStr] = useState<string>("");
  const [ccqPriceStr, setCcqPriceStr] = useState<string>("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // ─── Data loading ─────────────────────────────────────────────────────────

  useEffect(() => {
    let isActive = true;

    async function loadInvestments() {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/investments");
        if (!response.ok) throw new Error("Không thể tải danh sách tài sản.");
        const data = await response.json();
        if (isActive) setInvestments(data.investments);
      } catch (loadError) {
        if (isActive) {
          setInvestments([]);
          setError(loadError instanceof Error ? loadError.message : "Không thể tải danh sách tài sản.");
        }
      } finally {
        if (isActive) setIsLoading(false);
      }
    }

    void loadInvestments();
    return () => { isActive = false; };
  }, []);

  useEffect(() => {
    let isActive = true;

    async function loadStockSymbols() {
      try {
        const response = await fetch("/api/investments/stock-symbols");
        if (!response.ok) throw new Error("Không thể tải danh sách mã cổ phiếu.");
        const data = (await response.json()) as { stockSymbols: StockSymbol[] };
        if (isActive) setStockSymbols(data.stockSymbols);
      } catch (loadError) {
        if (isActive) {
          setStockSymbolError(loadError instanceof Error ? loadError.message : "Không thể tải danh sách mã cổ phiếu.");
        }
      }
    }

    void loadStockSymbols();
    return () => { isActive = false; };
  }, []);

  // ─── Derived data ─────────────────────────────────────────────────────────

  const totalAssets = useMemo(() => investments.reduce((sum, item) => {
    return sum + assetPresentValue(item);
  }, 0), [investments]);

  const totalCost = useMemo(() => investments.reduce((sum, item) => sum + assetCostValue(item), 0), [investments]);
  
  const totalPnL = useMemo(() => investments.reduce((sum, item) => sum + computePnl(item), 0), [investments]);

  const pnlPercent = totalCost > 0 ? (totalPnL / totalCost) * 100 : 0;

  /** Count items per tab for the badge */
  const tabCounts = useMemo(() => {
    const counts: Record<TabKey, number> = { overview: investments.length, gold: 0, stock: 0, saving: 0, fund: 0, crypto: 0, debt: 0, other: 0 };
    for (const inv of investments) {
      for (const [tab, types] of Object.entries(TAB_ASSET_MAP)) {
        if (types.includes(inv.type)) {
          counts[tab as TabKey]++;
        }
      }
    }
    return counts;
  }, [investments]);

  /** Investments filtered to the active tab + search query */
  const tabInvestments = useMemo(() => {
    if (activeTab === "overview") return [];
    const tabTypes = TAB_ASSET_MAP[activeTab];
    const normalizedQuery = query.trim().toLowerCase();
    return investments
      .filter((item) => tabTypes.includes(item.type) || (activeTab === "other" && item.type === "DEBT_INTEREST"))
      .filter((item) => {
        if (!normalizedQuery) return true;
        return (
          item.name.toLowerCase().includes(normalizedQuery) ||
          item.note.toLowerCase().includes(normalizedQuery) ||
          assetMeta[item.type].label.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [activeTab, investments, query]);

  const groups = useMemo(() => {
    const map = new Map<string, Investment[]>();
    for (const item of tabInvestments) {
      const key = `${item.type}:${item.name.trim().toLocaleLowerCase("vi")}`;
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return Array.from(map, ([key, items]) => ({ key, items }));
  }, [tabInvestments]);

  const overviewGroups = useMemo(() => TAB_KEYS.filter((key): key is Exclude<TabKey, "overview"> => key !== "overview").map((key) => {
    const items = investments.filter((item) => TAB_ASSET_MAP[key].includes(item.type));
    return { key, count: items.length, cost: items.reduce((sum, item) => sum + assetCostValue(item), 0), value: items.reduce((sum, item) => sum + assetPresentValue(item), 0), pnl: items.reduce((sum, item) => sum + computePnl(item), 0) };
  }).filter((group) => group.count > 0), [investments]);

  const marketPriceNames = useMemo(() => {
    if (activeTab !== "stock" && activeTab !== "gold") return [];
    const type = activeTab === "stock" ? "STOCK" : "GOLD";
    const names = new Map(investments.filter((item) => item.type === type).map((item) => [item.name.trim().toLocaleLowerCase("vi"), item.name.trim()]));
    return Array.from(names.values()).sort((a, b) => a.localeCompare(b, "vi"));
  }, [activeTab, investments]);

  useEffect(() => {
    const isStock = activeTab === "stock" && Boolean(priceName);
    const isGoldPair = activeTab === "gold" && priceName === GOLD_PRICE_PAIR;
    if (!priceDialog || (!isStock && !isGoldPair)) return;
    const controller = new AbortController();
    setPriceLoading(true);
    const unavailable = isStock
      ? "Không tải được giá HOSE. Bạn có thể nhập giá thủ công."
      : "Không lấy được giá Phú Quý hôm nay. Bạn có thể nhập giá thủ công.";
    async function loadMarketQuote() {
      try {
        const url = isStock
          ? `/api/market/stock?symbol=${encodeURIComponent(priceName)}`
          : "/api/market/gold?brand=phu-quy";
        const response = await fetch(url, { signal: controller.signal }).catch(() => null);
        if (!response) throw new Error(unavailable);
        const data = await readJsonResponse(response);
        const price = isStock ? data?.price : data?.buyPerChi;
        const date = typeof data?.date === "string" ? data.date : null;
        if (!response.ok || typeof price !== "number" || !Number.isSafeInteger(price) ||
          (isStock ? price <= 0 || !date : price <= PRIVATE_GOLD_DISCOUNT)) {
          throw new Error(typeof data?.error === "string" ? data.error : unavailable);
        }
        if (!controller.signal.aborted) {
          setPriceDraft(String(price));
          setStockQuoteDate(isStock ? date : null);
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setPriceError(failure instanceof Error ? failure.message : unavailable);
        }
      } finally {
        if (!controller.signal.aborted) setPriceLoading(false);
      }
    }
    void loadMarketQuote();
    return () => controller.abort();
  }, [activeTab, priceDialog, priceName]);

  function selectMarketPriceName(name: string) {
    setPriceName(name);
    setPriceDraft("");
    setStockQuoteDate(null);
    setPriceError(null);
    setPriceLoading(name === GOLD_PRICE_PAIR || (activeTab === "stock" && Boolean(name)));
  }

  function openMarketPriceDialog() {
    selectMarketPriceName(activeTab === "gold" ? GOLD_PRICE_PAIR : marketPriceNames.length === 1 ? marketPriceNames[0] : "");
    setPriceDialog(true);
  }

  async function saveMarketPrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (priceLoading || priceSaving) return;
    const price = parseStoredNumber(priceDraft);
    if (!priceName || !Number.isFinite(price) || price <= 0 || (activeTab !== "gold" && activeTab !== "stock")) {
      setPriceError("Chọn tài sản và nhập giá lớn hơn 0.");
      return;
    }
    const updateGoldPair = activeTab === "gold" && priceName === GOLD_PRICE_PAIR;
    if (updateGoldPair && (!Number.isSafeInteger(price) || price <= PRIVATE_GOLD_DISCOUNT)) {
      setPriceError("Giá Phú Quý phải là số nguyên lớn hơn 1.000.000 đ/chỉ.");
      return;
    }
    setPriceSaving(true);
    setPriceError(null);
    try {
      const payload = updateGoldPair
        ? { type: "GOLD", phuQuyPrice: price }
        : { type: activeTab === "gold" ? "GOLD" : "STOCK", name: priceName, currentPrice: price };
      const response = await fetch("/api/investments/market-price", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      type PriceUpdate = { ids: number[]; currentPrice: number };
      const data = (await readJsonResponse(response)) as PriceUpdate | { updates: PriceUpdate[] } | { error: string } | null;
      if (!data || "error" in data || !response.ok) {
        throw new Error(data && "error" in data ? data.error : "Không thể cập nhật giá thị trường.");
      }
      const updates = "updates" in data ? data.updates : [data];
      const priceById = new Map(updates.flatMap(({ ids, currentPrice }) => ids.map((id) => [id, currentPrice] as const)));
      setInvestments((current) => current.map((item) => {
        const currentPrice = priceById.get(item.id);
        return currentPrice === undefined ? item : { ...item, currentPrice };
      }));
      setPriceDialog(false);
    } catch (failure) {
      setPriceError(failure instanceof Error ? failure.message : "Không thể cập nhật giá thị trường.");
    } finally {
      setPriceSaving(false);
    }
  }

  const tabInvestmentIds = useMemo(() => tabInvestments.map((item) => item.id), [tabInvestments]);

  const stockSymbolOptions = useMemo(() => {
    const symbols = new Map<string, StockSymbol>();

    stockSymbols.forEach((item) => {
      symbols.set(item.symbol, item);
    });

    investments
      .filter((item) => item.type === "STOCK")
      .forEach((item) => {
        const symbol = normalizeStockSymbol(item.name);
        if (symbol && !symbols.has(symbol)) {
          symbols.set(symbol, { id: 0, symbol });
        }
      });

    return Array.from(symbols.values()).sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [investments, stockSymbols]);

  const allVisibleSelected =
    tabInvestmentIds.length > 0 && tabInvestmentIds.every((id) => selectedIds.includes(id));

  const someVisibleSelected =
    tabInvestmentIds.some((id) => selectedIds.includes(id)) && !allVisibleSelected;

  const selectedInvestments = useMemo(
    () => tabInvestments.filter((item) => selectedIds.includes(item.id)),
    [tabInvestments, selectedIds],
  );

  const selectedPresentValue = useMemo(
    () => selectedInvestments.reduce((sum, item) => sum + assetPresentValue(item), 0),
    [selectedInvestments],
  );

  const selectedCostValue = useMemo(
    () => selectedInvestments.reduce((sum, item) => sum + assetCostValue(item), 0),
    [selectedInvestments],
  );

  const selectedPnlValue = useMemo(
    () => selectedInvestments.reduce((sum, item) => sum + computePnl(item), 0),
    [selectedInvestments],
  );

  useEffect(() => {
    setSelectedIds((current) => {
      const next = current.filter((id) => tabInvestmentIds.includes(id));
      return next.length === current.length ? current : next;
    });
  }, [tabInvestmentIds]);

  // ─── Selection helpers ────────────────────────────────────────────────────

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds((current) => current.filter((id) => !tabInvestmentIds.includes(id)));
      return;
    }
    setSelectedIds((current) => Array.from(new Set([...current, ...tabInvestmentIds])));
  }

  function toggleSelectInvestment(id: number) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((itemId) => itemId !== id) : [...current, id],
    );
  }

  // ─── Form actions ─────────────────────────────────────────────────────────

  function openCreateDialog() {
    setEditingId(null);
    const dt = defaultTypeForTab(activeTab);
    setForm(createEmptyForm(dt));
    setIsFormOpen(true);
  }

  function openEditDialog(investment: Investment) {
    setEditingId(investment.id);
    setForm({
      name: investment.name,
      type: investment.type,
      quantity: String(investment.quantity),
      purchasePrice: String(investment.purchasePrice),
      currentPrice: investment.currentPrice > 0 ? String(investment.currentPrice) : "",
      interestRate: investment.interestRate ? String(investment.interestRate) : "",
      term: investment.term || "",
      member: investment.member,
      note: investment.note,
      date: investment.date,
    });
    setIsFormOpen(true);
  }

  function closeFormDialog() {
    setIsFormOpen(false);
    setEditingId(null);
    setForm(createEmptyForm(defaultTypeForTab(activeTab)));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantity = parseStoredNumber(form.quantity);
    const purchasePrice = parseStoredNumber(form.purchasePrice);
    const currentPrice = form.currentPrice.trim() === "" ? 0 : parseStoredNumber(form.currentPrice);
    const goldQuantityInvalid = form.type === "GOLD" && !isAllowedUnitQuantity(quantity);

    if (
      !quantity ||
      quantity <= 0 ||
      goldQuantityInvalid ||
      purchasePrice < 0 ||
      Number.isNaN(currentPrice) ||
      currentPrice < 0 ||
      !form.name
    ) {
      return;
    }

    const payload = {
      name: form.name.trim(),
      type: form.type,
      quantity,
      purchasePrice,
      currentPrice,
      interestRate: form.interestRate ? Number(form.interestRate) : null,
      term: form.term.trim() || null,
      member: form.member,
      note: form.note.trim(),
      date: form.date,
    };

    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch(editingId ? `/api/investments/${editingId}` : "/api/investments", {
        body: JSON.stringify(payload),
        headers: { "Content-Type": "application/json" },
        method: editingId ? "PATCH" : "POST",
      });

      if (!response.ok) throw new Error(editingId ? "Không thể lưu thay đổi tài sản." : "Không thể thêm tài sản.");
      const data = await response.json();
      const investment = data.investment;

      setInvestments((current) => {
        if (editingId) return current.map((item) => (item.id === investment.id ? investment : item));
        return [investment, ...current];
      });

      closeFormDialog();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Không thể lưu tài sản.");
    } finally {
      setIsSaving(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setIsSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/investments/${pendingDelete.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Không thể xóa tài sản.");
      setInvestments((current) => current.filter((item) => item.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Không thể xóa tài sản.");
    } finally {
      setIsSaving(false);
    }
  }

  // ─── Market price fetch ───────────────────────────────────────────────────

  function openStockSymbolDialog() {
    setStockSymbolDraft("");
    setEditingStockSymbolId(null);
    setStockSymbolError(null);
    setIsStockSymbolDialogOpen(true);
  }

  function closeStockSymbolDialog() {
    if (isStockSymbolSaving) return;
    setIsStockSymbolDialogOpen(false);
    setStockSymbolDraft("");
    setEditingStockSymbolId(null);
    setStockSymbolError(null);
  }

  function startEditStockSymbol(stockSymbol: StockSymbol) {
    if (stockSymbol.id === 0) return;
    setStockSymbolDraft(stockSymbol.symbol);
    setEditingStockSymbolId(stockSymbol.id);
    setStockSymbolError(null);
  }

  async function handleStockSymbolSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const symbol = normalizeStockSymbol(stockSymbolDraft);

    if (!symbol || isStockSymbolSaving) return;

    setIsStockSymbolSaving(true);
    setStockSymbolError(null);

    try {
      const response = await fetch(
        editingStockSymbolId ? `/api/investments/stock-symbols/${editingStockSymbolId}` : "/api/investments/stock-symbols",
        {
          body: JSON.stringify({ symbol }),
          headers: { "Content-Type": "application/json" },
          method: editingStockSymbolId ? "PATCH" : "POST",
        },
      );

      if (!response.ok) {
        const data = await readJsonResponse(response);
        throw new Error(typeof data?.error === "string" ? data.error : "Không thể lưu mã cổ phiếu.");
      }

      const data = (await response.json()) as { stockSymbol: StockSymbol };
      const saved = data.stockSymbol;
      const previous = editingStockSymbolId
        ? stockSymbols.find((item) => item.id === editingStockSymbolId)?.symbol
        : null;

      setStockSymbols((current) => {
        if (editingStockSymbolId) {
          return current
            .map((item) => (item.id === saved.id ? saved : item))
            .sort((a, b) => a.symbol.localeCompare(b.symbol));
        }

        const exists = current.some((item) => item.id === saved.id || item.symbol === saved.symbol);
        return (exists ? current.map((item) => (item.id === saved.id || item.symbol === saved.symbol ? saved : item)) : [...current, saved])
          .sort((a, b) => a.symbol.localeCompare(b.symbol));
      });

      if (previous) {
        if (form.type === "STOCK" && form.name === previous) {
          setForm((current) => ({ ...current, name: saved.symbol }));
        }
        setInvestments((current) =>
          current.map((item) => (item.type === "STOCK" && item.name === previous ? { ...item, name: saved.symbol } : item)),
        );
      } else if (form.type === "STOCK" && !form.name) {
        setForm((current) => ({ ...current, name: saved.symbol }));
      }

      setStockSymbolDraft("");
      setEditingStockSymbolId(null);
    } catch (submitError) {
      setStockSymbolError(submitError instanceof Error ? submitError.message : "Không thể lưu mã cổ phiếu.");
    } finally {
      setIsStockSymbolSaving(false);
    }
  }

  async function deleteStockSymbol(stockSymbol: StockSymbol) {
    if (stockSymbol.id === 0 || isStockSymbolSaving) return;

    setIsStockSymbolSaving(true);
    setStockSymbolError(null);

    try {
      const response = await fetch(`/api/investments/stock-symbols/${stockSymbol.id}`, { method: "DELETE" });

      if (!response.ok) {
        const data = await readJsonResponse(response);
        throw new Error(typeof data?.error === "string" ? data.error : "Không thể xóa mã cổ phiếu.");
      }

      setStockSymbols((current) => current.filter((item) => item.id !== stockSymbol.id));
      if (form.type === "STOCK" && form.name === stockSymbol.symbol) {
        setForm((current) => ({ ...current, name: "" }));
      }
    } catch (deleteError) {
      setStockSymbolError(deleteError instanceof Error ? deleteError.message : "Không thể xóa mã cổ phiếu.");
    } finally {
      setIsStockSymbolSaving(false);
    }
  }

  async function fetchGoldPrice() {
    setIsFetchingGold(true);
    setPriceError(null);

    try {
      const response = await fetch("/api/market/gold");
      const data = await readJsonResponse(response);
      const payload = data as {
        success?: boolean;
        error?: string;
        data?: { ring?: { buy: number; sell: number } };
      } | null;

      if (!response.ok || !payload?.success || !payload.data?.ring) {
        throw new Error(payload?.error || "Không thể tải giá vàng SJC.");
      }

      const ringBuyPerChi = payload.data.ring.buy / 10;
      const ringSellPerChi = payload.data.ring.sell / 10;
      setGoldPriceStr(`Vàng nhẫn SJC/chỉ - Mua: ${currency(ringBuyPerChi)} | Bán: ${currency(ringSellPerChi)}`);

      const goldAssets = investments.filter((item) => item.type === "GOLD");
      if (goldAssets.length > 0) {
        await Promise.all(
          goldAssets.map((asset) =>
            fetch(`/api/investments/${asset.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ currentPrice: ringBuyPerChi }),
            }),
          ),
        );

        setInvestments((current) =>
          current.map((item) => (item.type === "GOLD" ? { ...item, currentPrice: ringBuyPerChi } : item)),
        );
      }
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : "Không thể tải giá vàng SJC.");
    } finally {
      setIsFetchingGold(false);
    }
  }

  function quoteLabel(quote: { price: number; asOf?: string | null; kind: string } | null, fallback: string) {
    if (!quote) return fallback;
    const datePart = quote.asOf ? ` (${dateLabel(quote.asOf)})` : "";
    const kindPart = quote.kind === "nav" ? "NAV" : "Khớp";
    return `${kindPart}: ${currency(quote.price)}${datePart}`;
  }

  async function fetchCcqPrices() {
    setIsFetchingCcq(true);
    setPriceError(null);

    try {
      const response = await fetch("/api/market/ccq");
      const data = (await readJsonResponse(response)) as {
        success?: boolean;
        error?: string;
        data?: {
          dcds?: { price: number; asOf?: string | null; kind: string };
          etfVn30?: { price: number; asOf?: string | null; kind: string };
        };
      } | null;
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || "Không thể tải giá chứng chỉ quỹ.");
      }

      const dcdsQuote = data.data?.dcds ?? null;
      const etfQuote = data.data?.etfVn30 ?? null;
      const parts = [
        dcdsQuote ? `DCDS ${quoteLabel(dcdsQuote, "")}` : null,
        etfQuote ? `E1VFVN30 ${quoteLabel(etfQuote, "")}` : null,
      ].filter(Boolean);
      setCcqPriceStr(parts.join("  ·  "));

      const dcdsPrice = typeof dcdsQuote?.price === "number" ? dcdsQuote.price : null;
      const etfPrice = typeof etfQuote?.price === "number" ? etfQuote.price : null;

      const targets = investments.filter((item) => isFundType(item.type));
      if (targets.length > 0) {
        const updates = await Promise.all(
          targets.map(async (asset) => {
            const currentPrice = asset.type === "FUND_DCDS" ? dcdsPrice : etfPrice;
            if (currentPrice == null) return null;
            return fetch(`/api/investments/${asset.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ currentPrice }),
            });
          }),
        );

        if (updates.some((update) => update && !update.ok)) {
          const refresh = await fetch("/api/investments");
          if (refresh.ok) {
            const latest = (await refresh.json()) as { investments: Investment[] };
            setInvestments(latest.investments);
          }
          throw new Error("Một số lô chưa lưu được giá; vui lòng thử lại.");
        }

        setInvestments((current) =>
          current.map((item) => {
            if (item.type === "FUND_DCDS" && dcdsPrice != null) return { ...item, currentPrice: dcdsPrice };
            if (item.type === "FUND_ETF_VN30" && etfPrice != null) return { ...item, currentPrice: etfPrice };
            return item;
          }),
        );
      }
    } catch (err) {
      setPriceError(err instanceof Error ? err.message : "Không thể tải giá chứng chỉ quỹ.");
    } finally {
      setIsFetchingCcq(false);
    }
  }

  // ─── Tab-specific table renderers ─────────────────────────────────────────

  function renderGoldTable() {
    return (
      <table className="w-full min-w-[700px] border-collapse text-left text-xs">
        <thead className="bg-slate-50 uppercase tracking-wide text-slate-500">
          <tr>
            <th className="w-10 px-3 py-3">{selectAllCheckbox()}</th>
            <th className="px-3 py-3 font-semibold">Tên</th>
            <th className="px-3 py-3 font-semibold">Ngày mua</th>
            <th className="px-3 py-3 text-right font-semibold">Số chỉ</th>
            <th className="px-3 py-3 text-right font-semibold">Giá mua/chỉ</th>
            <th className="px-3 py-3 text-right font-semibold">Giá HT/chỉ</th>
            <th className="px-3 py-3 text-right font-semibold">Tổng vốn</th>
            <th className="px-3 py-3 text-right font-semibold">Lãi/Lỗ</th>
            <th className="px-3 py-3 text-right font-semibold">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tableBody(tabInvestments, (inv) => {
            const pnl = computePnl(inv);
            const pnlPct = inv.purchasePrice > 0 ? (pnl / (inv.purchasePrice * inv.quantity)) * 100 : 0;
            return (
              <>
                <td className="px-3 py-3 text-right font-medium">{formatQuantity(inv.quantity)}</td>
                <td className="px-3 py-3 text-right text-slate-500">{currency(inv.purchasePrice)}</td>
                <td className="px-3 py-3 text-right font-bold text-slate-900">{inv.currentPrice > 0 ? currency(inv.currentPrice) : "—"}</td>
                <td className="px-3 py-3 text-right text-slate-500">{currency(inv.purchasePrice * inv.quantity)}</td>
                <td className="px-3 py-3 text-right">{pnlCell(pnl, pnlPct)}</td>
              </>
            );
          })}
        </tbody>
      </table>
    );
  }

  function renderStockTable() {
    return (
      <table className="w-full min-w-[700px] border-collapse text-left text-xs">
        <thead className="bg-slate-50 uppercase tracking-wide text-slate-500">
          <tr>
            <th className="w-10 px-3 py-3">{selectAllCheckbox()}</th>
            <th className="px-3 py-3 font-semibold">Mã CK</th>
            <th className="px-3 py-3 font-semibold">Ngày mua</th>
            <th className="px-3 py-3 text-right font-semibold">Số CP</th>
            <th className="px-3 py-3 text-right font-semibold">Giá mua</th>
            <th className="px-3 py-3 text-right font-semibold">Giá HT</th>
            <th className="px-3 py-3 text-right font-semibold">Tổng vốn</th>
            <th className="px-3 py-3 text-right font-semibold">Lãi/Lỗ</th>
            <th className="px-3 py-3 text-right font-semibold">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tableBody(tabInvestments, (inv) => {
            const pnl = computePnl(inv);
            const pnlPct = inv.purchasePrice > 0 ? (pnl / (inv.purchasePrice * inv.quantity)) * 100 : 0;
            return (
              <>
                <td className="px-3 py-3 text-right font-medium">{formatQuantity(inv.quantity)}</td>
                <td className="px-3 py-3 text-right text-slate-500">{currency(inv.purchasePrice)}</td>
                <td className="px-3 py-3 text-right font-bold text-slate-900">{inv.currentPrice > 0 ? currency(inv.currentPrice) : "—"}</td>
                <td className="px-3 py-3 text-right text-slate-500">{currency(inv.purchasePrice * inv.quantity)}</td>
                <td className="px-3 py-3 text-right">{pnlCell(pnl, pnlPct)}</td>
              </>
            );
          })}
        </tbody>
      </table>
    );
  }

  function renderCryptoTable() {
    return (
      <table className="w-full min-w-[700px] border-collapse text-left text-xs">
        <thead className="bg-slate-50 uppercase tracking-wide text-slate-500">
          <tr>
            <th className="w-10 px-3 py-3">{selectAllCheckbox()}</th>
            <th className="px-3 py-3 font-semibold">Mã Coin</th>
            <th className="px-3 py-3 font-semibold">Ngày mua</th>
            <th className="px-3 py-3 text-right font-semibold">Số lượng</th>
            <th className="px-3 py-3 text-right font-semibold">Giá mua</th>
            <th className="px-3 py-3 text-right font-semibold">Giá HT</th>
            <th className="px-3 py-3 text-right font-semibold">Tổng vốn</th>
            <th className="px-3 py-3 text-right font-semibold">Lãi/Lỗ</th>
            <th className="px-3 py-3 text-right font-semibold">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tableBody(tabInvestments, (inv) => {
            const pnl = computePnl(inv);
            const pnlPct = inv.purchasePrice > 0 ? (pnl / (inv.purchasePrice * inv.quantity)) * 100 : 0;
            return (
              <>
                <td className="px-3 py-3 font-medium text-slate-900">{inv.name}</td>
                <td className="px-3 py-3 text-slate-500">{dateLabel(inv.date)}</td>
                <td className="px-3 py-3 text-right font-medium">{formatQuantity(inv.quantity)}</td>
                <td className="px-3 py-3 text-right text-slate-500">{currency(inv.purchasePrice)}</td>
                <td className="px-3 py-3 text-right font-bold text-slate-900">{inv.currentPrice > 0 ? currency(inv.currentPrice) : "—"}</td>
                <td className="px-3 py-3 text-right text-slate-500">{currency(inv.purchasePrice * inv.quantity)}</td>
                <td className="px-3 py-3 text-right">{pnlCell(pnl, pnlPct)}</td>
              </>
            );
          })}
        </tbody>
      </table>
    );
  }

  function renderSavingTable() {
    return (
      <table className="w-full min-w-[750px] border-collapse text-left text-xs">
        <thead className="bg-slate-50 uppercase tracking-wide text-slate-500">
          <tr>
            <th className="w-10 px-3 py-3">{selectAllCheckbox()}</th>
            <th className="px-3 py-3 font-semibold">Ngân hàng / Tên</th>
            <th className="px-3 py-3 font-semibold">Ngày gửi</th>
            <th className="px-3 py-3 text-right font-semibold">Số tiền gửi</th>
            <th className="px-3 py-3 text-right font-semibold">Lãi suất</th>
            <th className="px-3 py-3 text-right font-semibold">Kỳ hạn</th>
            <th className="whitespace-nowrap px-3 py-3 font-semibold">Ngày đáo hạn dự kiến</th>
            <th className="px-3 py-3 text-right font-semibold">Lãi dự kiến</th>
            <th className="px-3 py-3 text-right font-semibold">Tổng đáo hạn</th>
            <th className="px-3 py-3 text-right font-semibold">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tableBody(tabInvestments, (inv) => {
            const depositAmount = inv.purchasePrice * inv.quantity;
            const pnl = computePnl(inv);
            return (
              <>
                <td className="px-3 py-3 text-right font-semibold text-slate-900">{currency(depositAmount)}</td>
                <td className="px-3 py-3 text-right text-slate-700">{inv.interestRate ? `${inv.interestRate}%/năm` : "—"}</td>
                <td className="px-3 py-3 text-right text-slate-700">{inv.term ? `${inv.term} tháng` : "—"}</td>
                <td className="whitespace-nowrap px-3 py-3 text-slate-700">{savingMaturityLabel(inv.date, inv.term)}</td>
                <td className="px-3 py-3 text-right font-bold text-emerald-600">+{currency(pnl)}</td>
                <td className="px-3 py-3 text-right font-bold text-slate-900">{currency(depositAmount + pnl)}</td>
              </>
            );
          })}
        </tbody>
      </table>
    );
  }

  function renderFundTable() {
    return (
      <table className="w-full min-w-[800px] border-collapse text-left text-xs">
        <thead className="bg-slate-50 uppercase tracking-wide text-slate-500">
          <tr>
            <th className="w-10 px-3 py-3">{selectAllCheckbox()}</th>
            <th className="px-3 py-3 font-semibold">Tên CCQ</th>
            <th className="px-3 py-3 font-semibold">Loại quỹ</th>
            <th className="px-3 py-3 font-semibold">Ngày mua</th>
            <th className="px-3 py-3 text-right font-semibold">Số CCQ</th>
            <th className="px-3 py-3 text-right font-semibold">NAV mua</th>
            <th className="px-3 py-3 text-right font-semibold">NAV HT</th>
            <th className="px-3 py-3 text-right font-semibold">Tổng vốn</th>
            <th className="px-3 py-3 text-right font-semibold">Lãi/Lỗ</th>
            <th className="px-3 py-3 text-right font-semibold">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tableBody(tabInvestments, (inv) => {
            const meta = assetMeta[inv.type];
            const pnl = computePnl(inv);
            const pnlPct = inv.purchasePrice > 0 ? (pnl / (inv.purchasePrice * inv.quantity)) * 100 : 0;
            return (
              <>
                <td className="px-3 py-3"><Badge className={cn("text-[10px] px-1.5 py-0.5", meta.badge)}>{meta.label}</Badge></td>
                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-700">{dateLabel(inv.date)}</td>
                <td className="px-3 py-3 text-right font-medium">{formatQuantity(inv.quantity)}</td>
                <td className="px-3 py-3 text-right text-slate-500">{currency(inv.purchasePrice)}</td>
                <td className="px-3 py-3 text-right font-bold text-slate-900">{inv.currentPrice > 0 ? currency(inv.currentPrice) : "—"}</td>
                <td className="px-3 py-3 text-right text-slate-500">{currency(inv.purchasePrice * inv.quantity)}</td>
                <td className="px-3 py-3 text-right">{pnlCell(pnl, pnlPct)}</td>
              </>
            );
          }, /* skipDateColumn */ true)}
        </tbody>
      </table>
    );
  }

  function renderDebtTable() {
    return (
      <table className="w-full min-w-[600px] border-collapse text-left text-xs">
        <thead className="bg-slate-50 uppercase tracking-wide text-slate-500">
          <tr>
            <th className="w-10 px-3 py-3">{selectAllCheckbox()}</th>
            <th className="px-3 py-3 font-semibold">Tên khoản</th>
            <th className="px-3 py-3 font-semibold">Loại</th>
            <th className="px-3 py-3 font-semibold">Ngày</th>
            <th className="px-3 py-3 text-right font-semibold">Số tiền</th>
            <th className="px-3 py-3 font-semibold">Người QL</th>
            <th className="px-3 py-3 font-semibold">Ghi chú</th>
            <th className="px-3 py-3 text-right font-semibold">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tableBody(tabInvestments, (inv) => {
            const meta = assetMeta[inv.type];
            const amount = inv.currentPrice > 0 ? inv.currentPrice * inv.quantity : inv.purchasePrice * inv.quantity;
            return (
              <>
                <td className="px-3 py-3"><Badge className={cn("text-[10px] px-1.5 py-0.5", meta.badge)}>{meta.label}</Badge></td>
                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-700">{dateLabel(inv.date)}</td>
                <td className="px-3 py-3 text-right font-semibold text-slate-900">{currency(amount)}</td>
                <td className="px-3 py-3 text-slate-600">{memberMeta[inv.member].role}</td>
                <td className="px-3 py-3 max-w-[160px] truncate text-slate-500">{inv.note || "—"}</td>
              </>
            );
          }, /* skipDateColumn */ true)}
        </tbody>
      </table>
    );
  }

  function renderOtherTable() {
    return (
      <table className="w-full min-w-[650px] border-collapse text-left text-xs">
        <thead className="bg-slate-50 uppercase tracking-wide text-slate-500">
          <tr>
            <th className="w-10 px-3 py-3">{selectAllCheckbox()}</th>
            <th className="px-3 py-3 font-semibold">Tên</th>
            <th className="px-3 py-3 font-semibold">Loại</th>
            <th className="px-3 py-3 font-semibold">Ngày mua</th>
            <th className="px-3 py-3 text-right font-semibold">Giá đầu tư</th>
            <th className="px-3 py-3 text-right font-semibold">Giá HT</th>
            <th className="px-3 py-3 text-right font-semibold">Lãi/Lỗ</th>
            <th className="px-3 py-3 text-right font-semibold">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tableBody(tabInvestments, (inv) => {
            const meta = assetMeta[inv.type];
            const pnl = computePnl(inv);
            const pnlPct = inv.purchasePrice > 0 ? (pnl / (inv.purchasePrice * inv.quantity)) * 100 : 0;
            return (
              <>
                <td className="px-3 py-3"><Badge className={cn("text-[10px] px-1.5 py-0.5", meta.badge)}>{meta.label}</Badge></td>
                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-700">{dateLabel(inv.date)}</td>
                <td className="px-3 py-3 text-right text-slate-500">{currency(inv.purchasePrice)}</td>
                <td className="px-3 py-3 text-right font-bold text-slate-900">{currency(inv.currentPrice)}</td>
                <td className="px-3 py-3 text-right">{isZeroPnlType(inv.type) ? "—" : pnlCell(pnl, pnlPct)}</td>
              </>
            );
          }, /* skipDateColumn */ true)}
        </tbody>
      </table>
    );
  }

  // ─── Shared table helpers ─────────────────────────────────────────────────

  function selectAllCheckbox() {
    return (
      <input
        aria-label="Chọn tất cả"
        checked={allVisibleSelected}
        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
        disabled={isLoading || tabInvestmentIds.length === 0}
        onChange={toggleSelectAllVisible}
        ref={(input) => {
          if (input) input.indeterminate = someVisibleSelected;
        }}
        type="checkbox"
      />
    );
  }

  function pnlCell(pnl: number, pnlPct: number) {
    return (
      <>
        <div className={cn("font-bold", pnl >= 0 ? "text-emerald-600" : "text-rose-600")}>
          {pnl >= 0 ? "+" : ""}{currency(pnl)}
        </div>
        <div className={cn("text-[10px] font-semibold", pnl >= 0 ? "text-emerald-500" : "text-rose-500")}>
          {pnl >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%
        </div>
      </>
    );
  }

  function tableBody(items: Investment[], renderExtraCells: (inv: Investment) => ReactNode, skipDateColumn = false) {
    if (isLoading) {
      return <tr><td className="px-3 py-8 text-center text-slate-500" colSpan={12}>Đang tải...</td></tr>;
    }
    if (error) {
      return <tr><td className="px-3 py-8 text-center text-rose-600" colSpan={12}>{error}</td></tr>;
    }
    if (items.length === 0) {
      return <tr><td className="px-3 py-8 text-center text-slate-400 italic" colSpan={12}>Chưa có dữ liệu</td></tr>;
    }
    return items.map((inv) => {
      const meta = assetMeta[inv.type];
      const isSelected = selectedIds.includes(inv.id);
      return (
        <tr className={cn("bg-white transition hover:bg-purple-50/40", isSelected && "bg-emerald-50/70")} key={inv.id}>
          <td className="px-3 py-3">
            <input
              aria-label={`Chọn ${inv.name}`}
              checked={isSelected}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              onChange={() => toggleSelectInvestment(inv.id)}
              type="checkbox"
            />
          </td>
          <td className="px-3 py-3">
            <div className="flex items-center gap-2">
              <div className="grid h-7 w-7 place-items-center rounded-lg" style={{ backgroundColor: meta.chart + '20', color: meta.chart }}>
                <Icon name={meta.icon} className="h-3.5 w-3.5" />
              </div>
              <p className="font-bold text-slate-900">{inv.name}</p>
            </div>
          </td>
          {!skipDateColumn && <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-700">{dateLabel(inv.date)}</td>}
          {renderExtraCells(inv)}
          <td className="px-3 py-3">
            <div className="flex justify-end gap-1">
              <IconButton label="Sửa" onClick={() => openEditDialog(inv)}>
                <Icon className="h-3.5 w-3.5" name="edit" />
              </IconButton>
              <IconButton label="Xóa" onClick={() => setPendingDelete(inv)} tone="danger">
                <Icon className="h-3.5 w-3.5" name="trash" />
              </IconButton>
            </div>
          </td>
        </tr>
      );
    });
  }

  // ─── Tab-specific forms ───────────────────────────────────────────────────

  function renderForm() {
    const tab = activeTab === "overview" ? "gold" : activeTab;
    switch (tab) {
      case "gold": return renderGoldForm();
      case "stock": return renderStockForm();
      case "saving": return renderSavingForm();
      case "fund": return renderFundForm();
      case "debt": return renderDebtForm();
      case "other": return renderOtherForm();
    }
  }

  function renderGoldForm() {
    return (
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <Field id="name" label="Tên tài sản (VD: Vàng nhẫn SJC 24k)">
          <input className={inputClass()} id="name" onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))} required type="text" value={form.name} />
        </Field>

        <Field id="quantity" label="Số chỉ">
          <div className="grid gap-2">
            <QuantityCombobox
              id="quantity"
              onChange={(quantity) => setForm((c) => ({ ...c, quantity }))}
              placeholder="Chọn 0.5–5 hoặc nhập tay"
              value={form.quantity}
            />
            {form.quantity.trim() && !isAllowedUnitQuantity(parseStoredNumber(form.quantity)) ? (
              <p className="text-xs font-medium text-rose-600">Số lượng không hợp lệ. Dùng 0.5 hoặc 1, 2, 3…</p>
            ) : null}
          </div>
        </Field>

        {priceFields("Giá mua/chỉ", "Giá HT/chỉ (không bắt buộc)")}
        {memberDateFields()}
        {noteField()}
        {formButtons()}
      </form>
    );
  }

  function renderStockForm() {
    return (
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <Field id="name" label="Mã cổ phiếu">
          <div className="flex gap-2">
            <select
              className={cn(inputClass(), "min-w-0 flex-1")}
              id="name"
              onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
              required
              value={form.name}
            >
              <option value="">Chọn mã</option>
              {stockSymbolOptions.map((stockSymbol) => (
                <option key={`${stockSymbol.id}-${stockSymbol.symbol}`} value={stockSymbol.symbol}>
                  {stockSymbol.symbol}
                </option>
              ))}
            </select>
            <Button className="shrink-0 px-3" onClick={openStockSymbolDialog} variant="secondary">
              <Icon className="h-4 w-4" name="edit" />
              Mã
            </Button>
          </div>
        </Field>

        <Field id="quantity" label="Số lượng cổ phiếu">
          <input className={inputClass()} id="quantity" inputMode="decimal" onChange={(e) => setForm((c) => ({ ...c, quantity: canonicalizeQuantityInput(e.target.value) }))} required value={form.quantity} />
        </Field>

        {priceFields("Giá mua", "Giá hiện tại (không bắt buộc)")}
        {memberDateFields()}
        {noteField()}
        {formButtons()}
      </form>
    );
  }

  function renderSavingForm() {
    return (
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <Field id="name" label="Ngân hàng / Tên sổ (VD: STK Vietcombank)">
          <input className={inputClass()} id="name" onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))} required type="text" value={form.name} />
        </Field>

        <Field id="purchasePrice" label="Số tiền gửi">
          <input
            className={inputClass()}
            id="purchasePrice"
            inputMode="decimal"
            onChange={(e) => setForm((c) => ({ ...c, purchasePrice: canonicalizeNumberInput(e.target.value) }))}
            required
            value={formatNumberInput(form.purchasePrice)}
          />
          {form.purchasePrice && <p className="text-xs italic text-rose-600">{readMoney(form.purchasePrice)}</p>}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2 rounded-md bg-emerald-50 p-4 border border-emerald-100">
          <Field id="interestRate" label="Lãi suất (%/năm)">
            <input className={inputClass()} id="interestRate" min="0" step="any" onChange={(e) => setForm((c) => ({ ...c, interestRate: e.target.value }))} placeholder="VD: 5.5" type="number" value={form.interestRate} />
          </Field>
          <Field id="term" label="Kỳ hạn (Tháng)">
            <input className={inputClass()} id="term" min="1" step="1" onChange={(e) => setForm((c) => ({ ...c, term: e.target.value }))} placeholder="VD: 6" type="number" value={form.term} />
          </Field>
        </div>

        {memberDateFields()}
        <p className="text-sm text-slate-600">Ngày đáo hạn dự kiến: <strong>{savingMaturityLabel(form.date, form.term)}</strong></p>
        {noteField()}
        {formButtons()}
      </form>
    );
  }

  function renderFundForm() {
    return (
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="type" label="Loại quỹ">
            <select
              className={inputClass()}
              id="type"
              onChange={(e) => {
                const nextType = e.target.value as AssetType;
                setForm((c) => ({
                  ...c,
                  type: nextType,
                  name: FUND_DEFAULT_NAMES[nextType] ?? c.name,
                }));
              }}
              value={form.type}
            >
              <option value="FUND_DCDS">{assetMeta.FUND_DCDS.label}</option>
              <option value="FUND_ETF_VN30">{assetMeta.FUND_ETF_VN30.label}</option>
            </select>
          </Field>
          <Field id="name" label="Tên CCQ">
            <input className={inputClass()} id="name" onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))} required type="text" value={form.name} />
          </Field>
        </div>

        <Field id="quantity" label="Số CCQ">
          <div className="grid gap-2">
            <QuantityCombobox
              id="quantity"
              onChange={(quantity) => setForm((c) => ({ ...c, quantity }))}
              placeholder="Chọn 0.5–5 hoặc nhập tay (vd: 10.56)"
              value={form.quantity}
            />
          </div>
        </Field>

        {priceFields("Giá NAV mua / CCQ", "Giá NAV hiện tại / CCQ (không bắt buộc)")}
        {memberDateFields()}
        {noteField()}
        {formButtons()}
      </form>
    );
  }

  function renderDebtForm() {
    return (
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <Field id="type" label="Loại">
          <select
            className={inputClass()}
            id="type"
            onChange={(e) => setForm((c) => ({ ...c, type: e.target.value as AssetType }))}
            value={form.type}
          >
            <option value="DEBT">{assetMeta.DEBT.label}</option>
            <option value="DEBT_INTEREST">{assetMeta.DEBT_INTEREST.label}</option>
            <option value="LOAN">{assetMeta.LOAN.label}</option>
          </select>
        </Field>

        <Field id="name" label="Tên khoản (VD: Vay mua nhà, Cho bạn A vay)">
          <input className={inputClass()} id="name" onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))} required type="text" value={form.name} />
        </Field>

        <Field id="purchasePrice" label="Số tiền">
          <input
            className={inputClass()}
            id="purchasePrice"
            inputMode="decimal"
            onChange={(e) => setForm((c) => ({ ...c, purchasePrice: canonicalizeNumberInput(e.target.value) }))}
            required
            value={formatNumberInput(form.purchasePrice)}
          />
          {form.purchasePrice && <p className="text-xs italic text-rose-600">{readMoney(form.purchasePrice)}</p>}
        </Field>

        {memberDateFields()}
        {noteField()}
        {formButtons()}
      </form>
    );
  }

  function renderOtherForm() {
    return (
      <form className="grid gap-4" onSubmit={handleSubmit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="type" label="Loại hình">
            <select
              className={inputClass()}
              id="type"
              onChange={(e) => setForm((c) => ({ ...c, type: e.target.value as AssetType }))}
              value={form.type}
            >
              <option value="REAL_ESTATE">{assetMeta.REAL_ESTATE.label}</option>
              <option value="CRYPTO">{assetMeta.CRYPTO.label}</option>
              <option value="OVERDRAFT_REPAY">{assetMeta.OVERDRAFT_REPAY.label}</option>
              <option value="CAKE_BONUS">{assetMeta.CAKE_BONUS.label}</option>
              <option value="COMMISSION">{assetMeta.COMMISSION.label}</option>
              <option value="OTHER">{assetMeta.OTHER.label}</option>
            </select>
          </Field>
          <Field id="name" label="Tên tài sản">
            <input className={inputClass()} id="name" onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))} required type="text" value={form.name} />
          </Field>
        </div>

        {priceFields("Giá đầu tư", "Giá hiện tại (không bắt buộc)")}
        {memberDateFields()}
        {noteField()}
        {formButtons()}
      </form>
    );
  }

  // ─── Shared form field helpers ────────────────────────────────────────────

  function priceFields(buyLabel: string, currentLabel: string) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="purchasePrice" label={buyLabel}>
          <input
            className={inputClass()}
            id="purchasePrice"
            inputMode="decimal"
            onChange={(e) => setForm((c) => ({ ...c, purchasePrice: canonicalizeNumberInput(e.target.value) }))}
            required
            value={formatNumberInput(form.purchasePrice)}
          />
          {form.purchasePrice && <p className="text-xs italic text-rose-600">{readMoney(form.purchasePrice)}</p>}
        </Field>
        <Field id="currentPrice" label={currentLabel}>
          <input
            className={inputClass()}
            id="currentPrice"
            inputMode="decimal"
            onChange={(e) => setForm((c) => ({ ...c, currentPrice: canonicalizeNumberInput(e.target.value) }))}
            value={formatNumberInput(form.currentPrice)}
          />
          {form.currentPrice && <p className="text-xs italic text-rose-600">{readMoney(form.currentPrice)}</p>}
        </Field>
      </div>
    );
  }

  function memberDateFields() {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="member" label="Người quản lý">
          <select className={inputClass()} id="member" onChange={(e) => setForm((c) => ({ ...c, member: e.target.value as FamilyMember }))} value={form.member}>
            {familyMembers.map((member) => (
              <option key={member} value={member}>
                {memberMeta[member].role}
              </option>
            ))}
          </select>
        </Field>
        <Field id="date" label="Ngày mua/bắt đầu">
          <DateField className={inputClass()} id="date" onChange={(next) => setForm((c) => ({ ...c, date: next }))} required value={form.date} />
        </Field>
      </div>
    );
  }

  function noteField() {
    return (
      <Field id="note" label="Ghi chú">
        <input className={inputClass()} id="note" onChange={(e) => setForm((c) => ({ ...c, note: e.target.value }))} type="text" value={form.note} />
      </Field>
    );
  }

  function formButtons() {
    return (
      <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button className="w-full sm:w-fit" disabled={isSaving} onClick={closeFormDialog} variant="secondary">Hủy</Button>
        <Button className="w-full sm:w-fit" disabled={isSaving} type="submit">
          {isSaving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Thêm tài sản"}
        </Button>
      </div>
    );
  }

  // ─── Form dialog title/description per tab ────────────────────────────────

  function formTitle() {
    if (editingId) return "Sửa tài sản";
    const tab = activeTab === "overview" ? "gold" : activeTab;
    const meta = tabMeta[tab];
    return `Thêm ${meta.label}`;
  }

  function formDescription() {
    const tab = activeTab === "overview" ? "gold" : activeTab;
    switch (tab) {
      case "gold": return "Nhập thông tin vàng, số chỉ và giá mua.";
      case "stock": return "Nhập mã cổ phiếu, số lượng và giá mua.";
      case "saving": return "Nhập thông tin sổ tiết kiệm, lãi suất và kỳ hạn.";
      case "fund": return "Nhập thông tin chứng chỉ quỹ, NAV mua và số CCQ.";
      case "debt": return "Nhập thông tin khoản nợ hoặc cho vay.";
      case "other": return "Nhập thông tin tài sản.";
    }
  }

  // ─── Render tab content ───────────────────────────────────────────────────

  function renderTabContent() {
    if (activeTab === "overview") return renderOverview();
    return renderCategoryTab();
  }



  function renderOverview() {
    const today = vietnamToday();
    const assetTotalToday = isLoading || error ? null : investments.reduce((sum, item) =>
      item.date <= today ? sum + assetPresentValue(item) : sum, 0);
    return (
      <>
        <Card className="p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <div><p className="text-xs text-slate-500">Tổng tài sản hiện tại</p><p className="text-xl font-bold text-slate-950">{currency(totalAssets)}</p></div>
            <div className="hidden md:block"><p className="text-xs text-slate-500">Tổng vốn đầu tư</p><p className="font-semibold">{currency(totalCost)}</p></div>
            <div className={cn("rounded-md px-2 py-1 text-sm font-semibold", totalPnL >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>Lãi/Lỗ: {totalPnL >= 0 ? "+" : ""}{currency(totalPnL)} ({pnlPercent.toFixed(2)}%)</div>
          </div>
          <p className="mt-1 text-xs text-slate-500 md:hidden">Vốn đầu tư: {currency(totalCost)}</p>
        </Card>
        {/* Bar chart (60%) + Donut chart (40%) */}
        <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
          {/* Monthly bar chart */}
          <Card className="p-5">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-slate-950">Tổng tài sản theo tháng</h2>
              <p className="mt-1 text-sm text-slate-500">So sánh tài sản hôm nay với mốc chốt ngày 1 tháng trước, theo giờ Việt Nam.</p>
            </div>
            <MonthlyAssetHistory today={today} currentTotal={assetTotalToday} />
          </Card>

          {/* Donut chart */}
          <Card className="p-5">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-slate-950">Phân bổ tài sản</h2>
              <p className="mt-1 text-sm text-slate-500">Tỷ trọng theo loại hình đầu tư.</p>
            </div>
            <OverviewAllocation investments={investments} totalAssets={totalAssets} onNavigate={(tab) => { setActiveTab(tab); setQuery(""); }} />
          </Card>
        </div>
        <Card className="p-4">
          <h2 className="mb-3 font-bold text-slate-950">Tóm tắt các nhóm tài sản</h2>
          <div className="hidden md:block"><table className="w-full text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="pb-2">Nhóm tài sản</th><th className="pb-2 text-right">Số lượng</th><th className="pb-2 text-right">Tổng vốn</th><th className="pb-2 text-right">Giá trị HT</th><th className="pb-2 text-right">Lãi/Lỗ</th></tr></thead><tbody>{overviewGroups.map((group) => <tr className="border-b border-slate-100" key={group.key}><td className="py-2"><button className="font-semibold text-purple-700" onClick={() => { setActiveTab(group.key); setQuery(""); }} type="button">{tabMeta[group.key].label}</button></td><td className="text-right">{group.count}</td><td className="text-right">{currency(group.cost)}</td><td className="text-right">{currency(group.value)}</td><td className={cn("text-right", group.pnl < 0 ? "text-rose-600" : "text-emerald-700")}>{currency(group.pnl)}</td></tr>)}</tbody></table></div>
          <div className="grid gap-2 md:hidden">{overviewGroups.map((group) => <button className="rounded-lg border border-slate-200 p-3 text-left text-sm" key={group.key} onClick={() => { setActiveTab(group.key); setQuery(""); }} type="button"><span className="flex justify-between gap-2 font-semibold"><span>{tabMeta[group.key].label} · {group.count} khoản</span><span>{currency(group.value)}</span></span><span className="mt-1 flex justify-between gap-2 text-xs text-slate-500"><span>Vốn {currency(group.cost)}</span><span className={group.pnl < 0 ? "text-rose-600" : "text-emerald-700"}>Lãi/Lỗ {currency(group.pnl)}</span></span></button>)}</div>
        </Card>
      </>
    );
  }

  function renderCategoryTab() {
    const meta = tabMeta[activeTab];
    const showType = (TAB_ASSET_MAP[activeTab as Exclude<TabKey, "overview">] || []).length > 1;

    const categoryAssets = investments.filter((inv) =>
      TAB_ASSET_MAP[activeTab as Exclude<TabKey, "overview">]?.includes(inv.type)
    );
    const categoryTotalAssets = categoryAssets.reduce((sum, inv) => sum + assetPresentValue(inv), 0);
    const categoryCost = categoryAssets.reduce((sum, inv) => sum + assetCostValue(inv), 0);
    const categoryPnl = categoryAssets.reduce((sum, inv) => sum + computePnl(inv), 0);
    const quantity = categoryAssets.reduce((sum, inv) => sum + inv.quantity, 0);
    const sameAsset = new Set(categoryAssets.map((item) => `${item.type}:${item.name.trim().toLocaleLowerCase("vi")}`)).size === 1;
    const supportsGroups = activeTab === "gold" || activeTab === "stock" || activeTab === "fund";
    const categoryAssetsByType = Object.entries(
      categoryAssets.reduce((acc, inv) => {
        const current = acc[inv.type] ?? { amount: 0, quantity: 0 };
        current.amount += Math.abs(assetPresentValue(inv));
        current.quantity += inv.quantity;
        acc[inv.type] = current;
        return acc;
      }, {} as Record<string, { amount: number; quantity: number }>),
    )
      .map(([type, row]) => ({ type: type as AssetType, amount: row.amount, quantity: row.quantity }))
      .sort((a, b) => b.amount - a.amount);

    return (
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr] items-start">
        <Card className="overflow-hidden order-2 xl:order-1">
        {/* Sub-header */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-xl font-bold text-slate-950">{meta.label}</h2>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {/* Gold price button */}
              {activeTab === "gold" && (
                <Button variant="outline" onClick={openMarketPriceDialog}>
                  <Icon name="sparkles" className="w-4 h-4 text-yellow-500" />
                  Cập nhật giá
                </Button>
              )}
              {activeTab === "stock" && <Button variant="outline" onClick={openMarketPriceDialog}>Cập nhật giá</Button>}
              {/* CCQ price button */}
              {activeTab === "fund" && (
                <Button variant="outline" onClick={fetchCcqPrices} disabled={isFetchingCcq}>
                  <Icon name="briefcase" className="w-4 h-4 text-indigo-500" />
                  {isFetchingCcq ? "Đang lấy giá..." : "Cập nhật giá CCQ"}
                </Button>
              )}
              <Button className="w-full sm:w-fit" disabled={isSaving} onClick={openCreateDialog}>
                <Icon className="h-4 w-4" name="plus" />
                Thêm {meta.label}
              </Button>
            </div>
          </div>

          {/* Market price info */}
          {activeTab === "gold" && goldPriceStr && <p className="text-xs font-bold text-yellow-600">{goldPriceStr}</p>}
          {activeTab === "fund" && ccqPriceStr && <p className="text-xs font-bold text-indigo-600">{ccqPriceStr}</p>}
          {priceError && <p className="text-xs font-semibold text-rose-600">{priceError}</p>}

          {activeTab === "other" && <div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded bg-emerald-50 p-2 text-emerald-800">Thưởng / Thu nhập khác: {currency(categoryAssets.filter((item) => item.type === "CAKE_BONUS" || item.type === "COMMISSION").reduce((sum, item) => sum + item.currentPrice * item.quantity, 0))}</div><div className="rounded bg-rose-50 p-2 text-rose-800">Chi phí / Trả nợ: {currency(investments.filter((item) => item.type === "OVERDRAFT_REPAY" || item.type === "DEBT_INTEREST").reduce((sum, item) => sum + (item.purchasePrice || item.currentPrice) * item.quantity, 0))}</div></div>}
          {supportsGroups && <div className="flex flex-wrap gap-2" role="group" aria-label="Chế độ xem tài sản"><button className={cn("rounded-md px-3 py-2 text-xs font-semibold", viewMode === "grouped" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700")} onClick={() => setViewMode("grouped")} type="button">Tổng hợp theo mã/loại</button><button className={cn("rounded-md px-3 py-2 text-xs font-semibold", viewMode === "lots" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700")} onClick={() => setViewMode("lots")} type="button">Lịch sử lệnh mua (DCA)</button></div>}

          {/* Search */}
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <Icon className="h-4 w-4" name="search" />
            </span>
            <input className={cn(inputClass(), "w-full pl-9")} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm tên tài sản..." type="search" value={query} />
          </div>
        </div>

        {/* Selection bar */}
        {selectedInvestments.length > 0 ? (
          <div className="flex flex-col gap-1 border-b border-emerald-200 bg-emerald-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium text-emerald-950">
              Đã chọn <span className="font-bold">{selectedInvestments.length}</span> tài sản
            </p>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
              <p className="text-slate-600">
                Vốn: <span className="font-semibold text-slate-800">{currency(selectedCostValue)}</span>
              </p>
              <p className="font-bold text-emerald-900">
                Tổng hiện tại: {currency(selectedPresentValue)}
              </p>
              <p className={cn("font-bold", selectedPnlValue >= 0 ? "text-emerald-600" : "text-rose-600")}>
                Lãi/lỗ: {selectedPnlValue >= 0 ? "+" : ""}{currency(selectedPnlValue)}
              </p>
            </div>
          </div>
        ) : null}

        {/* Desktop table */}
        {activeTab === "other" ? <div className="grid gap-4 p-3">{[
          { label: "Thưởng / Thu nhập khác", types: ["CAKE_BONUS", "COMMISSION"] },
          { label: "Chi phí / Trả nợ", types: ["OVERDRAFT_REPAY", "DEBT_INTEREST"] },
          { label: "Tài sản khác", types: ["REAL_ESTATE", "OTHER"] },
        ].map((section) => { const search = query.trim().toLowerCase(); const items = investments.filter((item) => section.types.includes(item.type) && (!search || item.name.toLowerCase().includes(search) || item.note.toLowerCase().includes(search) || assetMeta[item.type].label.toLowerCase().includes(search))); return <section className="grid gap-2" key={section.label}><h3 className="text-sm font-bold text-slate-700">{section.label} · {items.length} khoản</h3>{items.map((inv) => <InvestmentCard key={inv.id} inv={inv} isSelected={selectedIds.includes(inv.id)} showType onToggleSelect={() => toggleSelectInvestment(inv.id)} onEdit={() => openEditDialog(inv)} onDelete={() => setPendingDelete(inv)} />)}</section>; })}</div> : supportsGroups && viewMode === "grouped" ? <div className="grid max-h-[600px] gap-2 overflow-y-auto p-3">
          {isLoading ? <p className="p-3 text-sm text-slate-500">Đang tải...</p> : error ? <p className="p-3 text-sm text-rose-600">{error}</p> : groups.length === 0 ? <p className="p-3 text-sm text-slate-500">Chưa có dữ liệu</p> : groups.map(({ key, items }) => {
            const qty = items.reduce((sum, item) => sum + item.quantity, 0);
            const cost = items.reduce((sum, item) => sum + assetCostValue(item), 0);
            const value = items.reduce((sum, item) => sum + assetPresentValue(item), 0);
            const pnl = items.reduce((sum, item) => sum + computePnl(item), 0);
            const prices = Array.from(new Set(items.map((item) => item.currentPrice)));
            return <details className="rounded-lg border border-slate-200" key={key}>
              <summary className="cursor-pointer list-none p-3 hover:bg-slate-50"><div className="flex justify-between gap-2 text-sm"><strong>{items[0].name} · {items.length} lô</strong><strong>{currency(value)}</strong></div><div className="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-slate-600"><span>SL {formatQuantity(qty)} · Giá vốn TB {currency(qty ? cost / qty : 0)}</span><span>Giá HT {prices.length === 1 && prices[0] > 0 ? currency(prices[0]) : "Khác nhau / chưa có"}</span><span>Vốn {currency(cost)}</span><span className={pnl < 0 ? "text-rose-600" : "text-emerald-700"}>Lãi/Lỗ {currency(pnl)}</span></div></summary>
              <div className="grid gap-2 border-t border-slate-100 p-2">{items.map((inv) => <InvestmentCard key={inv.id} inv={inv} isSelected={selectedIds.includes(inv.id)} showType={showType} onToggleSelect={() => toggleSelectInvestment(inv.id)} onEdit={() => openEditDialog(inv)} onDelete={() => setPendingDelete(inv)} />)}</div>
            </details>;
          })}
        </div> : <>
        <div className="hidden md:block overflow-x-auto max-h-[540px] overflow-y-auto">
          {activeTab === "gold" && renderGoldTable()}
          {activeTab === "stock" && renderStockTable()}
          {activeTab === "saving" && renderSavingTable()}
          {activeTab === "fund" && renderFundTable()}
          {activeTab === "crypto" && renderCryptoTable()}
          {activeTab === "debt" && renderDebtTable()}
        </div>

        {/* Mobile card grid */}
        <div className="block md:hidden p-4 max-h-[600px] overflow-y-auto">
          {isLoading ? (
            <p className="py-8 text-center text-slate-500">Đang tải...</p>
          ) : error ? (
            <p className="py-8 text-center text-rose-600">{error}</p>
          ) : tabInvestments.length === 0 ? (
            <p className="py-8 text-center text-slate-400 italic">Chưa có dữ liệu</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {tabInvestments.map((inv) => (
                <InvestmentCard
                  key={inv.id}
                  inv={inv}
                  isSelected={selectedIds.includes(inv.id)}
                  showType={showType}
                  onToggleSelect={() => toggleSelectInvestment(inv.id)}
                  onEdit={() => openEditDialog(inv)}
                  onDelete={() => setPendingDelete(inv)}
                />
              ))}
            </div>
          )}
        </div>
        </>}
      </Card>
      
      {/* Right side chart for category */}
      <Card className="p-5 xl:sticky xl:top-24 order-1 xl:order-2">
        {supportsGroups && categoryAssets.length > 0 && (
          <AssetOverviewDonut tab={activeTab} cost={categoryCost} value={categoryTotalAssets} quantity={quantity} />
        )}
        {["gold", "stock", "saving", "other", "fund"].includes(activeTab) ? (
          <div className="grid grid-cols-2 gap-3 text-sm"><div><p className="text-slate-500">Tổng vốn</p><p className="font-bold">{currency(categoryCost)}</p></div><div><p className="text-slate-500">Giá vốn TB</p><p className="font-bold">{sameAsset && quantity ? currency(categoryCost / quantity) : "—"}</p></div><div><p className="text-slate-500">Giá trị hiện tại</p><p className="font-bold">{currency(categoryTotalAssets)}</p></div><div><p className="text-slate-500">Lãi/Lỗ</p><p className={cn("font-bold", categoryPnl < 0 ? "text-rose-600" : "text-emerald-700")}>{currency(categoryPnl)}</p></div></div>
        ) : (
          <>
            <div className="mb-5">
              <h2 className="text-xl font-bold text-slate-950">
                {`Phân bổ ${meta.label.toLowerCase()}`}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Tỷ trọng các tài sản trong danh mục này.
              </p>
            </div>
            {categoryAssets.length > 0 ? (
              <InvestmentDonut data={categoryAssetsByType} total={categoryTotalAssets} />
            ) : (
              <div className="grid h-48 place-items-center text-sm italic text-slate-400">
                Chưa có tài sản
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

  // ─── Main render ──────────────────────────────────────────────────────────

  return (
    <div className="flex w-full flex-col gap-3 px-2.5 py-2">
      {/* Tab bar */}
      <div className="sticky top-16 z-20 -mx-2.5 overflow-x-auto bg-[#fffaf3] px-2.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:top-0">
        <div className="flex gap-1.5 min-w-max rounded-xl bg-slate-100 p-1.5">
          {TAB_KEYS.map((tabKey) => {
            const meta = tabMeta[tabKey];
            const count = tabCounts[tabKey];
            const isActive = activeTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition-all whitespace-nowrap",
                  isActive
                    ? "bg-white text-slate-950 shadow-sm ring-1 ring-slate-200"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/50",
                )}
                onClick={() => {
                  setActiveTab(tabKey);
                  setQuery("");
                  setSelectedIds([]);
                }}
              >
                <Icon name={meta.icon} className={cn("h-4 w-4", isActive && tabKey !== "overview" && `text-${meta.color}-500`)} />
                <span>{meta.label}</span>
                {tabKey !== "overview" && count > 0 && (
                  <span className={cn(
                    "ml-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold",
                    isActive
                      ? "bg-slate-950 text-white"
                      : "bg-slate-200 text-slate-600",
                  )}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      {renderTabContent()}

      {priceDialog && <div className="fixed inset-0 z-50 flex items-end bg-slate-950/40 sm:items-center sm:justify-center sm:p-4" role="presentation">
        <div aria-modal="true" aria-labelledby="market-price-title" className="w-full rounded-t-2xl bg-white p-4 shadow-xl sm:max-w-md sm:rounded-xl" role="dialog">
          <h2 className="text-lg font-bold" id="market-price-title">Cập nhật giá thị trường</h2>
          <p className="mt-1 text-xs text-slate-500">Giá được áp dụng cho tất cả lô cùng {activeTab === "stock" ? "mã cổ phiếu" : "loại vàng"}.</p>
          <form className="mt-4 grid gap-3" onSubmit={saveMarketPrice}>
            <label className="grid gap-1 text-sm font-medium">
              {activeTab === "stock" ? "Mã cổ phiếu" : "Loại vàng"}
              <select className={inputClass()} disabled={priceSaving} onChange={(event) => selectMarketPriceName(event.target.value)} required value={priceName}>
                <option value="">Chọn tài sản</option>
                {activeTab === "gold" && <option value={GOLD_PRICE_PAIR}>Phú Quý và Tư Nhân</option>}
                {marketPriceNames.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {priceName === GOLD_PRICE_PAIR ? "Giá mua vào Phú Quý (VND/chỉ)" : activeTab === "stock" ? "Giá hiện tại (VND/cổ phiếu)" : "Giá hiện tại (VND)"}
              <input className={inputClass()} disabled={priceLoading || priceSaving} inputMode="decimal" onChange={(event) => {
                setPriceDraft(canonicalizeNumberInput(event.target.value));
                setStockQuoteDate(null);
                setPriceError(null);
              }} required value={formatNumberInput(priceDraft)} />
            </label>
            {priceLoading && <p className="text-sm text-slate-500" role="status">{activeTab === "stock" ? `Đang lấy giá HOSE cho ${priceName}…` : "Đang lấy giá Phú Quý hôm nay…"}</p>}
            {activeTab === "stock" && stockQuoteDate && <p className="text-sm text-slate-600">HOSE · Phiên {formatDisplayDate(stockQuoteDate)}</p>}
            {priceName === GOLD_PRICE_PAIR && parseStoredNumber(priceDraft) > PRIVATE_GOLD_DISCOUNT && (
              <p className="text-sm text-slate-700">Giá Tư Nhân: <strong>{currency(parseStoredNumber(priceDraft) - PRIVATE_GOLD_DISCOUNT)}/chỉ</strong></p>
            )}
            {priceError && <p className="text-sm text-rose-600" role="alert">{priceError}</p>}
            <div className="flex gap-2"><Button className="flex-1" disabled={priceSaving} onClick={() => setPriceDialog(false)} variant="secondary">Hủy</Button><Button className="flex-1" disabled={priceLoading || priceSaving} type="submit">{priceSaving ? "Đang lưu..." : "Lưu giá"}</Button></div>
          </form>
        </div>
      </div>}

      {/* Form dialog */}
      <Dialog description={formDescription()} onClose={closeFormDialog} open={isFormOpen} title={formTitle()}>
        {renderForm()}
      </Dialog>

      <Dialog description="Quản lý danh sách mã dùng trong dropdown chứng khoán." onClose={closeStockSymbolDialog} open={isStockSymbolDialogOpen} title="Quản lý mã cổ phiếu">
        <div className="grid gap-4">
          <form className="grid gap-3" onSubmit={handleStockSymbolSubmit}>
            <Field id="stock-symbol" label="Mã cổ phiếu">
              <input
                className={inputClass()}
                id="stock-symbol"
                maxLength={16}
                onChange={(event) => setStockSymbolDraft(normalizeStockSymbol(event.target.value))}
                placeholder="VD: MBB"
                required
                value={stockSymbolDraft}
              />
            </Field>
            {stockSymbolError ? <p className="text-sm font-medium text-rose-600">{stockSymbolError}</p> : null}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              {editingStockSymbolId ? (
                <Button
                  className="w-full sm:w-fit"
                  disabled={isStockSymbolSaving}
                  onClick={() => {
                    setEditingStockSymbolId(null);
                    setStockSymbolDraft("");
                    setStockSymbolError(null);
                  }}
                  variant="secondary"
                >
                  Hủy sửa
                </Button>
              ) : null}
              <Button className="w-full sm:w-fit" disabled={isStockSymbolSaving} type="submit">
                {isStockSymbolSaving ? "Đang lưu..." : editingStockSymbolId ? "Lưu mã" : "Thêm mã"}
              </Button>
            </div>
          </form>

          <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-3 font-semibold">Mã</th>
                  <th className="px-3 py-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockSymbolOptions.map((stockSymbol) => (
                  <tr key={`${stockSymbol.id}-${stockSymbol.symbol}`}>
                    <td className="px-3 py-3 font-bold text-slate-900">{stockSymbol.symbol}</td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        <IconButton label="Sửa mã" onClick={() => startEditStockSymbol(stockSymbol)}>
                          <Icon className="h-3.5 w-3.5" name="edit" />
                        </IconButton>
                        <IconButton label="Xóa mã" onClick={() => deleteStockSymbol(stockSymbol)} tone="danger">
                          <Icon className="h-3.5 w-3.5" name="trash" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog description="Bạn có chắc chắn muốn xoá tài sản này?" onClose={() => setPendingDelete(null)} open={Boolean(pendingDelete)} title="Xóa tài sản?">
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button className="w-full sm:w-fit" disabled={isSaving} onClick={() => setPendingDelete(null)} variant="secondary">Hủy</Button>
          <Button className="w-full sm:w-fit" disabled={isSaving} onClick={confirmDelete} variant="danger">
            {isSaving ? "Đang xóa..." : "Xóa"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
