"use client";

import { FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  apiCreateEvent, apiCreateEventCategory, apiDeleteEvent, apiUpdateEvent,
  type GrowthEvent, type GrowthEventCategory,
} from "@/lib/growth-api";
import { buildMonthCells, WEEKDAY_HEADERS } from "@/lib/calendar-month";
import { lunarFullLabelFromDateKey } from "@/lib/lunar-date";
import { vietnamToday } from "@/lib/vietnam-date";
import { DateField } from "./date-field";
import { Icon } from "./icons";

const SYSTEM_COLORS: Record<string, string> = {
  wedding: "#E11D48",
  memorial: "#9333EA",
  birthday: "#F59E0B",
  maintenance: "#2563EB",
  other: "#64748B",
};
const COLOR_PRESETS = [...Object.values(SYSTEM_COLORS), "#10B981", "#0EA5E9"];
const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);
const DAYS_IN_MS = 86_400_000;
const fieldClass = "min-h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 md:text-sm";
const primaryClass = "inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-slate-900 px-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50";
const iconButtonClass = "grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-35";

function subscribeDesktop(notify: () => void) {
  const media = window.matchMedia("(min-width: 1280px)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function isDesktopViewport() { return window.matchMedia("(min-width: 1280px)").matches; }
function subscribeMobile(notify: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
function isMobileViewport() { return !window.matchMedia("(min-width: 768px)").matches; }
function serverViewport() { return false; }

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function categoryColor(id: string, savedColor?: string) {
  return SYSTEM_COLORS[id] ?? savedColor ?? SYSTEM_COLORS.other;
}

function displayDay(date: string) { return `${date.slice(8, 10)}/${date.slice(5, 7)}`; }
function monthOf(date: string) { return Number(date.slice(5, 7)); }
function daysUntil(date: string, today: string) {
  return (Date.parse(date) - Date.parse(today)) / DAYS_IN_MS;
}

type EventForm = {
  id?: string;
  date: string;
  text: string;
  note: string;
  budgetAmount: string;
  categoryId: string;
};

function CategoryChip({ label, color, selected, onClick }: {
  label: string; color: string; selected: boolean; onClick: () => void;
}) {
  return (
    <button
      aria-pressed={selected}
      className={cn("inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold", selected ? "border-slate-700 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-400")}
      onClick={onClick}
      type="button"
    >
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </button>
  );
}

function EventMonth({ monthKey, today, eventsByDate, selectedDay, onDay, compact }: {
  monthKey: string;
  today: string;
  eventsByDate: Map<string, GrowthEvent[]>;
  selectedDay: string | null;
  onDay: (date: string) => void;
  compact?: boolean;
}) {
  const cells = useMemo(() => buildMonthCells(monthKey), [monthKey]);
  return (
    <section aria-label={`Tháng ${monthOf(monthKey)} năm ${monthKey.slice(0, 4)}`} className="min-w-0">
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500">
        {WEEKDAY_HEADERS.map((day) => <span className="py-1" key={day}>{day}</span>)}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((cell) => {
          const dayEvents = cell.inMonth ? eventsByDate.get(cell.dateKey) : undefined;
          const colors = Array.from(new Set(dayEvents?.map((event) => categoryColor(event.categoryId, event.category?.color))));
          const ring = colors.length > 1
            ? `conic-gradient(${colors.map((color, i) => `${color} ${i / colors.length * 100}% ${(i + 1) / colors.length * 100}%`).join(", ")})`
            : colors[0];
          const selected = selectedDay === cell.dateKey;
          const isToday = cell.dateKey === today;
          const content = (
            <>
              <span className={cn("grid place-items-center rounded-full p-[2px]", compact ? "size-[19px] text-[10px]" : "size-7 text-sm")} style={ring ? { background: ring } : undefined}>
                <span className={cn("grid size-full place-items-center rounded-full leading-none", selected ? "bg-slate-900 text-white" : isToday ? "bg-amber-100 text-amber-900" : "bg-white")}>{cell.solarDay}</span>
              </span>
              <span className={cn("leading-none text-slate-500", compact ? "text-[9px]" : "text-[10px]")}>{cell.inMonth ? cell.lunarLabel : ""}</span>
            </>
          );
          const cellClass = cn("flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-md font-semibold", compact ? "min-h-8" : "min-h-11", !cell.inMonth && "opacity-30");
          if (!dayEvents?.length) return <div aria-current={isToday ? "date" : undefined} className={cellClass} key={cell.dateKey}>{content}</div>;
          const label = `${displayDay(cell.dateKey)}, âm lịch ${cell.lunarLabel}: ${dayEvents.map((event) => event.text).join(", ")}`;
          return (
            <button aria-current={isToday ? "date" : undefined} aria-label={label} aria-pressed={selected} className={cn(cellClass, "hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500", selected && "bg-amber-50")} data-event-day={cell.dateKey} key={cell.dateKey} onClick={() => onDay(cell.dateKey)} title={label} type="button">
              {content}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function YearlyEventsPanel({ year, availableYears, events, categories, isLoading, loadError, onYearChange, onChanged }: {
  year: string;
  availableYears: string[];
  events: GrowthEvent[];
  categories: GrowthEventCategory[];
  isLoading: boolean;
  loadError: string | null;
  onYearChange: (year: string) => void;
  onChanged: () => void;
}) {
  const today = vietnamToday();
  const isDesktop = useSyncExternalStore(subscribeDesktop, isDesktopViewport, serverViewport);
  const isMobile = useSyncExternalStore(subscribeMobile, isMobileViewport, serverViewport);
  const [view, setView] = useState<"list" | "month">("list");
  const [mobileTab, setMobileTab] = useState<"month" | "list">("month");
  const [monthFilter, setMonthFilter] = useState(0);
  const [calendarMonth, setCalendarMonth] = useState<number | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [focusedEventDay, setFocusedEventDay] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<{ day: string; id: string } | null>(null);
  const [form, setForm] = useState<EventForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState("");
  const [newCatColor, setNewCatColor] = useState(COLOR_PRESETS[0]);
  const [newCategory, setNewCategory] = useState<GrowthEventCategory | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formOpen = form !== null;
  const summaryUnavailable = !events.length && (isLoading || loadError !== null);

  const categoryList = newCategory && !categories.some((item) => item.id === newCategory.id)
    ? [...categories, newCategory] : categories;
  const yearEvents = useMemo(() => events.filter((event) => event.date.startsWith(`${year}-`))
    .sort((a, b) => a.date.localeCompare(b.date) || a.text.localeCompare(b.text, "vi")), [events, year]);
  const activeMonth = calendarMonth ?? (today.startsWith(year)
    ? monthOf(today)
    : monthOf(yearEvents.find((event) => event.date >= today)?.date ?? yearEvents[0]?.date ?? "0000-01"));
  const monthView = isMobile ? mobileTab === "month" : !isDesktop && view === "month";
  const filterText = query.trim().toLocaleLowerCase("vi");
  const matchesFilters = (event: GrowthEvent) =>
    (!monthFilter || monthOf(event.date) === monthFilter) &&
    (categoryFilter === "all" || event.categoryId === categoryFilter) &&
    (!filterText || [event.text, event.note, event.category?.label].some((text) => text?.toLocaleLowerCase("vi").includes(filterText)));

  const groups = new Map<number, GrowthEvent[]>();
  for (const event of yearEvents) {
    const month = monthOf(event.date);
    if (monthView ? month !== activeMonth || (selectedDay && event.date !== selectedDay) : !matchesFilters(event)) continue;
    const items = groups.get(month) ?? [];
    items.push(event);
    groups.set(month, items);
  }

  const eventsByDate = useMemo(() => {
    const days = new Map<string, GrowthEvent[]>();
    for (const event of yearEvents) {
      const items = days.get(event.date) ?? [];
      items.push(event);
      days.set(event.date, items);
    }
    return days;
  }, [yearEvents]);

  const { occurred, upcoming7, upcoming30 } = useMemo(() => {
    let occurred = 0, upcoming7 = 0, upcoming30 = 0;
    for (const event of yearEvents) {
      const days = daysUntil(event.date, today);
      if (days < 0) occurred++;
      if (days >= 0 && days <= 7) upcoming7++;
      if (days >= 0 && days <= 30) upcoming30++;
    }
    return { occurred, upcoming7, upcoming30 };
  }, [today, yearEvents]);

  useEffect(() => {
    if (!highlight || !isDesktop) return;
    const target = document.getElementById(`event-card-${highlight.id}`);
    const list = listRef.current;
    if (target && list) {
      const top = target.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop - 8;
      list.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    const timeout = window.setTimeout(() => setHighlight(null), 2000);
    return () => window.clearTimeout(timeout);
  }, [highlight, isDesktop]);

  useEffect(() => {
    if (!formOpen) return;
    const dialog = dialogRef.current;
    dialog?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = overflow;
    };
  }, [formOpen]);

  function changeYear(next: string) {
    setCalendarMonth(null);
    setMonthFilter(0);
    setSelectedDay(null);
    setFocusedEventDay(null);
    setHighlight(null);
    onYearChange(next);
  }

  function changeView(next: "list" | "month") {
    if (next === view) return;
    setView(next);
    setSelectedDay(null);
  }

  function clickDesktopDay(date: string) {
    const dayEvents = eventsByDate.get(date);
    if (!dayEvents?.length) return;
    const matching = dayEvents.find(matchesFilters);
    if (!matching) {
      setMonthFilter(monthOf(date));
      setCategoryFilter("all");
      setQuery("");
    }
    setHighlight({ day: date, id: (matching ?? dayEvents[0]).id });
  }

  function openForm(next: EventForm) {
    setNewCatOpen(false);
    setNewCatLabel("");
    setNewCatColor(COLOR_PRESETS[0]);
    setConfirmDelete(false);
    setError(null);
    setForm(next);
  }

  function openCreate() {
    const month = monthView ? activeMonth : monthFilter;
    const fallback = month
      ? `${year}-${String(month).padStart(2, "0")}-01`
      : today.startsWith(year) ? today : `${year}-01-01`;
    openForm({
      date: (monthView ? selectedDay : highlight?.day) ?? fallback,
      text: "", note: "", budgetAmount: "",
      categoryId: categoryList.find((item) => item.id === "other")?.id ?? categoryList[0]?.id ?? "",
    });
  }

  async function saveForm(event: FormEvent) {
    event.preventDefault();
    if (!form || busy) return;
    const text = form.text.trim();
    if (!text || !form.date || !form.categoryId) {
      setError("Nhập tiêu đề, ngày và danh mục.");
      return;
    }
    const budgetRaw = form.budgetAmount.trim();
    const budgetAmount = budgetRaw === "" ? null : Number(budgetRaw);
    if (budgetAmount !== null && (!Number.isInteger(budgetAmount) || budgetAmount < 0)) {
      setError("Dự trù chi phí phải là số nguyên VND.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const data = { date: form.date, text, note: form.note, budgetAmount, categoryId: form.categoryId };
      if (form.id) await apiUpdateEvent(form.id, data);
      else await apiCreateEvent({ member: "GIA_DINH", ...data });
      setForm(null);
      if (form.date.startsWith(`${year}-`)) onChanged();
      else if (availableYears.includes(form.date.slice(0, 4))) changeYear(form.date.slice(0, 4));
      else onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được sự kiện.");
    } finally {
      setBusy(false);
    }
  }

  async function removeEvent(id: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiDeleteEvent(id);
      setForm(null);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không xóa được sự kiện.");
    } finally {
      setBusy(false);
    }
  }

  async function createCategory() {
    const label = newCatLabel.trim();
    if (!label || busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await apiCreateEventCategory({ label, color: newCatColor });
      setNewCategory(created.category);
      setForm((current) => current && { ...current, categoryId: created.category.id });
      setNewCatOpen(false);
      setNewCatLabel("");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tạo được danh mục.");
    } finally {
      setBusy(false);
    }
  }

  function updateForm<K extends keyof EventForm>(key: K, value: EventForm[K]) {
    setForm((current) => current && { ...current, [key]: value });
  }

  return (
    <section className={cn("grid min-w-0 gap-3 sm:gap-4", isMobile && "pb-[calc(5rem+env(safe-area-inset-bottom))]")}>
      <header className={cn("flex min-w-0 items-center justify-between gap-2", isMobile && "sticky top-16 z-10 -mx-3 border-b border-slate-200 bg-[#fffaf3] px-3 py-2 sm:-mx-5 sm:px-5")}>
        <h1 className="text-base font-bold tracking-tight text-slate-950 sm:text-2xl">Sự kiện gia đình</h1>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <select aria-label="Chọn năm" className={cn(fieldClass, "text-sm")} onChange={(event) => changeYear(event.target.value)} value={year}>
            {availableYears.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
          <button className={primaryClass} disabled={categoryList.length === 0} onClick={openCreate} type="button">
            <Icon className="size-3.5" name="plus" /> {isMobile ? "Thêm" : "Thêm sự kiện"}
          </button>
        </div>
      </header>

      {(!isMobile || monthView) && <dl aria-label="Tổng quan sự kiện" className={isMobile
        ? "grid grid-cols-4 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200"
        : "grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-4"}>
        {[
          ["Tổng sự kiện", yearEvents.length],
          ["Đã diễn ra", occurred],
          ["Sắp tới 7 ngày", upcoming7],
          ["Sắp tới 30 ngày", upcoming30],
        ].map(([label, value]) => (
          <div className={isMobile
            ? "grid min-w-0 justify-items-center gap-0.5 bg-white px-1 py-1.5 text-center"
            : "flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 sm:px-3 sm:py-2"} key={label}>
            <dt className={isMobile ? "text-[10px] font-medium leading-tight text-slate-600" : "text-xs font-medium text-slate-600 sm:text-sm"}>{label}</dt>
            <dd className="text-base font-bold tabular-nums text-slate-900">{summaryUnavailable ? "—" : value}</dd>
          </div>
        ))}
      </dl>}

      {loadError && <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{loadError}<button className="shrink-0 font-semibold underline" onClick={onChanged} type="button">Thử lại</button></div>}

      {!isMobile && <div aria-label="Kiểu hiển thị sự kiện" className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 xl:hidden" role="group">
        {([["list", "Danh sách"], ["month", "Lịch tháng"]] as const).map(([mode, label]) => (
          <button aria-pressed={view === mode} className={cn("min-h-9 rounded-lg text-sm font-semibold", view === mode ? "bg-white text-slate-950 shadow-sm" : "text-slate-600")} key={mode} onClick={() => changeView(mode)} type="button">{label}</button>
        ))}
      </div>}

      {monthView && (
        <div className="rounded-xl border border-slate-200 bg-white p-2.5 xl:hidden">
          <div className="mb-2 flex items-center justify-between gap-2">
            <button aria-label="Tháng trước" className={iconButtonClass} disabled={activeMonth === 1} onClick={() => { setCalendarMonth(activeMonth - 1); setSelectedDay(null); }} type="button"><Icon className="size-4 rotate-180" name="chevronRight" /></button>
            <h2 className="font-bold text-slate-950">Tháng {activeMonth}/{year}</h2>
            <button aria-label="Tháng sau" className={iconButtonClass} disabled={activeMonth === 12} onClick={() => { setCalendarMonth(activeMonth + 1); setSelectedDay(null); }} type="button"><Icon className="size-4" name="chevronRight" /></button>
          </div>
          <EventMonth eventsByDate={eventsByDate} monthKey={`${year}-${String(activeMonth).padStart(2, "0")}`} onDay={(date) => setSelectedDay((current) => current === date ? null : date)} selectedDay={selectedDay} today={today} />
        </div>
      )}

      <div className="grid min-w-0 items-start gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3 xl:sticky xl:top-3">
          {!monthView && (
            <div className="grid min-w-0 gap-2 border-b border-slate-100 pb-2.5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <div className="relative min-w-0">
                  <Icon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" name="search" />
                  <input aria-label="Tìm sự kiện" className={cn(fieldClass, "w-full pl-8")} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm sự kiện" type="search" value={query} />
                </div>
                <select aria-label="Lọc theo tháng" className={cn(fieldClass, "text-sm")} onChange={(event) => {
                  const month = Number(event.target.value);
                  setMonthFilter(month);
                  if (month && !isMobile) setCalendarMonth(month);
                }} value={monthFilter}>
                  <option value={0}>Tất cả tháng</option>
                  {MONTHS.map((month) => <option key={month} value={month}>Tháng {month}</option>)}
                </select>
              </div>
              <div aria-label="Lọc theo danh mục" className="flex min-w-0 items-center gap-1.5 overflow-x-auto overscroll-x-contain py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:flex-wrap" role="group">
                <CategoryChip color={SYSTEM_COLORS.other} label="Tất cả" onClick={() => setCategoryFilter("all")} selected={categoryFilter === "all"} />
                {categoryList.map((category) => <CategoryChip color={categoryColor(category.id, category.color)} key={category.id} label={category.label} onClick={() => setCategoryFilter(category.id)} selected={categoryFilter === category.id} />)}
              </div>
            </div>
          )}

          {isMobile && monthView && (
            <div className="flex min-h-9 items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Sự kiện tháng{selectedDay ? ` · ${displayDay(selectedDay)}` : ""}</h2>
              {selectedDay && <button className="min-h-9 shrink-0 px-1 text-xs font-semibold text-slate-700 underline" onClick={() => setSelectedDay(null)} type="button">Xem cả tháng</button>}
            </div>
          )}
          <div className="space-y-3 xl:max-h-[calc(100dvh-9rem)] xl:overflow-y-auto xl:pr-1" ref={listRef}>
            {isLoading && !yearEvents.length ? <p className="py-6 text-center text-sm text-slate-500" role="status">Đang tải sự kiện…</p> : groups.size === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">{loadError ? "Chưa tải được sự kiện." : monthView ? selectedDay ? "Ngày này chưa có sự kiện." : "Tháng này chưa có sự kiện." : "Không có sự kiện khớp bộ lọc."}</p>
            ) : Array.from(groups, ([month, items]) => (
              <section className="pt-2" key={month}>
                {(!isMobile || !monthView) && <h2 className="mb-1.5 flex items-center justify-between text-sm font-semibold text-slate-700">
                  {monthView && selectedDay ? `Sự kiện ngày ${displayDay(selectedDay)}` : `Tháng ${month}`}
                  {monthView && selectedDay && <button className="min-h-8 text-xs font-medium text-slate-600 underline" onClick={() => setSelectedDay(null)} type="button">Bỏ chọn ngày</button>}
                </h2>}
                <ul className="space-y-1.5">
                  {items.map((item) => {
                    const days = daysUntil(item.date, today);
                    const lunar = lunarFullLabelFromDateKey(item.date).split(" · ")[0];
                    const color = categoryColor(item.categoryId, item.category?.color);
                    const highlighted = (monthView ? selectedDay : highlight?.day) === item.date;
                    return (
                      <li key={item.id}>
                        <button
                          className={cn("grid w-full grid-cols-[3.35rem_minmax(0,1fr)] gap-2 rounded-lg border px-2 py-2 text-left transition-colors", highlighted ? "border-amber-400 bg-amber-50 ring-1 ring-inset ring-amber-300" : "border-slate-200 bg-white hover:border-slate-400")}
                          id={`event-card-${item.id}`}
                          onBlur={() => setFocusedEventDay(null)}
                          onClick={() => openForm({ id: item.id, date: item.date, text: item.text, note: item.note, budgetAmount: item.budgetAmount == null ? "" : String(item.budgetAmount), categoryId: item.categoryId })}
                          onFocus={() => setFocusedEventDay(item.date)}
                          type="button"
                        >
                          <span className="flex flex-col items-center justify-center border-r border-slate-200 pr-1 text-center">
                            <time className="text-sm font-bold tabular-nums text-slate-950" dateTime={item.date}>{displayDay(item.date)}</time>
                            <span className="text-[10px] leading-tight text-slate-600">{lunar}</span>
                          </span>
                          <span className="min-w-0">
                            <span className="mb-1 flex flex-wrap items-center gap-1">
                              <span className="inline-flex max-w-full items-center gap-1 rounded-full border bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-800" style={{ borderColor: color }}>
                                <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                                <span className="break-words">{item.category?.label ?? "Khác"}</span>
                              </span>
                              <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-semibold", days < 0 ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-800")}>{days < 0 ? "Đã diễn ra" : days === 0 ? "Hôm nay" : `Còn ${days} ngày`}</span>
                            </span>
                            <span className="block break-words text-sm font-semibold leading-snug text-slate-950">{item.text}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </div>

        {isDesktop && (
          <div aria-label={`Lịch năm ${year}`} className="hidden min-w-0 grid-cols-3 gap-2 xl:grid">
            {MONTHS.map((month) => (
              <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-2" key={month}>
                <h2 className="mb-1 px-1 text-xs font-semibold text-slate-700">Tháng {month}</h2>
                <EventMonth compact eventsByDate={eventsByDate} monthKey={`${year}-${String(month).padStart(2, "0")}`} onDay={clickDesktopDay} selectedDay={highlight?.day ?? focusedEventDay} today={today} />
              </div>
            ))}
          </div>
        )}
      </div>

      {isMobile && (
        <nav aria-label="Các tab sự kiện gia đình" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 gap-1 border-t border-slate-200 bg-white px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden">
          {([["month", "Tổng quan & Lịch", "calendar"], ["list", "Danh sách", "search"]] as const).map(([tab, label, icon]) => (
            <button
              aria-pressed={mobileTab === tab}
              className={cn("grid min-h-12 min-w-0 content-center justify-items-center gap-0.5 rounded-lg text-xs font-semibold", mobileTab === tab ? "bg-slate-900 text-white" : "text-slate-600")}
              key={tab}
              onClick={() => {
                if (tab === mobileTab) return;
                setMobileTab(tab);
                window.scrollTo({ top: 0, behavior: "instant" });
              }}
              type="button"
            >
              <Icon className="size-[18px]" name={icon} />{label}
            </button>
          ))}
        </nav>
      )}

      {form && (
        <dialog
          aria-labelledby="family-event-form-title"
          className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-2xl border border-slate-200 bg-white p-0 text-slate-950 shadow-xl backdrop:bg-slate-950/45 md:inset-0 md:m-auto md:max-w-md md:rounded-2xl"
          onCancel={(event) => { event.preventDefault(); if (!busy) setForm(null); }}
          onClick={(event) => { if (event.target === event.currentTarget && !busy) setForm(null); }}
          ref={dialogRef}
        >
          <form onSubmit={saveForm}>
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-2.5">
              <h2 className="text-lg font-bold" id="family-event-form-title">{form.id ? "Sửa sự kiện" : "Thêm sự kiện"}</h2>
              <button aria-label="Đóng biểu mẫu" className={iconButtonClass} disabled={busy} onClick={() => setForm(null)} type="button"><Icon className="size-4" name="x" /></button>
            </div>
            <fieldset className="grid min-w-0 gap-3 p-4" disabled={busy}>
              <label className="grid gap-1 text-sm font-medium">
                Tiêu đề sự kiện
                <input className={fieldClass} onChange={(event) => updateForm("text", event.target.value)} required value={form.text} />
              </label>
              <div className="grid gap-1 text-sm font-medium">
                <label htmlFor="family-event-date">Ngày dương lịch</label>
                <DateField className={cn(fieldClass, "w-full")} id="family-event-date" onChange={(date) => updateForm("date", date)} required value={form.date} />
                {form.date && <span className="text-xs font-normal text-slate-600">Âm lịch: {lunarFullLabelFromDateKey(form.date)}</span>}
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-sm font-medium" id="family-event-categories">Danh mục</span>
                  <button aria-expanded={newCatOpen} className="text-xs font-semibold text-slate-600 underline" onClick={() => setNewCatOpen((open) => !open)} type="button">+ Danh mục</button>
                </div>
                <div aria-labelledby="family-event-categories" className="flex flex-wrap gap-1.5" role="group">
                  {categoryList.map((category) => <CategoryChip color={categoryColor(category.id, category.color)} key={category.id} label={category.label} onClick={() => updateForm("categoryId", category.id)} selected={form.categoryId === category.id} />)}
                </div>
                {newCatOpen && (
                  <div className="mt-2 grid gap-2 rounded-lg bg-slate-50 p-2">
                    <input aria-label="Tên danh mục mới" className={fieldClass} onChange={(event) => setNewCatLabel(event.target.value)} placeholder="Tên danh mục mới" value={newCatLabel} />
                    <div aria-label="Màu danh mục mới" className="flex flex-wrap gap-2" role="group">
                      {COLOR_PRESETS.map((color) => <button aria-label={`Màu ${color}`} aria-pressed={newCatColor === color} className={cn("size-7 rounded-full", newCatColor === color && "ring-2 ring-slate-600 ring-offset-2")} key={color} onClick={() => setNewCatColor(color)} style={{ backgroundColor: color }} type="button" />)}
                    </div>
                    <button className={cn(primaryClass, "justify-self-start")} disabled={!newCatLabel.trim()} onClick={() => void createCategory()} type="button">Lưu danh mục</button>
                  </div>
                )}
              </div>
              <label className="grid gap-1 text-sm font-medium">
                Ghi chú
                <textarea className={cn(fieldClass, "min-h-16 py-2")} onChange={(event) => updateForm("note", event.target.value)} value={form.note} />
              </label>
              <details className="text-sm text-slate-600" open={Boolean(form.id)}>
                <summary className="cursor-pointer">Dự trù chi phí (không bắt buộc)</summary>
                <input aria-label="Dự trù chi phí (VND)" className={cn(fieldClass, "mt-1 w-full")} inputMode="numeric" onChange={(event) => updateForm("budgetAmount", event.target.value)} value={form.budgetAmount} />
              </details>
              {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
            </fieldset>
            <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-white px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {form.id && !confirmDelete && <button className="mr-auto min-h-10 text-sm font-semibold text-rose-700" disabled={busy} onClick={() => setConfirmDelete(true)} type="button">Xóa</button>}
              {form.id && confirmDelete ? (
                <>
                  <p className="mr-auto text-sm text-slate-700">Xóa sự kiện này?</p>
                  <button className={iconButtonClass} disabled={busy} onClick={() => setConfirmDelete(false)} type="button">Hủy</button>
                  <button className={cn(primaryClass, "bg-rose-700 hover:bg-rose-800")} disabled={busy} onClick={() => void removeEvent(form.id!)} type="button">{busy ? "Đang xóa…" : "Xác nhận xóa"}</button>
                </>
              ) : <button className={primaryClass} disabled={busy} type="submit">{busy ? "Đang lưu…" : "Lưu sự kiện"}</button>}
            </div>
          </form>
        </dialog>
      )}
    </section>
  );
}
