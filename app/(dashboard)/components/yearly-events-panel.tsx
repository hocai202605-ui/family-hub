"use client";

import { FormEvent, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  apiCreateEvent, apiCreateEventCategory, apiDeleteEvent, apiUpdateEvent,
  type GrowthEvent, type GrowthEventCategory,
} from "@/lib/growth-api";
import { buildMonthCells, WEEKDAY_HEADERS } from "@/lib/calendar-month";
import { calendarDates, getVietnamHolidays, lunarDayLabel, type FamilyHoliday } from "@/lib/vietnam-holidays";
import { formatDisplayDate } from "@/lib/display-date";
import { solarToLunar, lunarFullLabelFromDateKey } from "@/lib/lunar-date";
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

type CalendarEvent = GrowthEvent | FamilyHoliday;

function lunarOf(event: CalendarEvent) {
  if ("isHoliday" in event) return event.lunar;
  const [year, month, day] = event.date.split("-").map(Number);
  return lunarDayLabel(solarToLunar(day, month, year));
}

const EventMonth = memo(function EventMonth({ monthKey, today, eventsByDate, selectedDay, onDay }: {
  monthKey: string;
  today: string;
  eventsByDate: Map<string, CalendarEvent[]>;
  selectedDay: string | null;
  onDay: (date: string) => void;
}) {
  const cells = useMemo(() => buildMonthCells(monthKey), [monthKey]);
  return (
    <section aria-label={`Tháng ${monthOf(monthKey)} năm ${monthKey.slice(0, 4)}`} className="min-w-0 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
      <h2 className="mb-1 px-1 text-sm font-semibold text-slate-800">Tháng {monthOf(monthKey)}</h2>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500">
        {WEEKDAY_HEADERS.map(day => <span className="py-1" key={day}>{day}</span>)}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((cell, index) => {
          if (!cell.inMonth) return <span key={cell.dateKey} />;
          const items = eventsByDate.get(cell.dateKey) ?? [];
          const holiday = items.find((item): item is FamilyHoliday => "isHoliday" in item);
          const family = items.filter(item => !("isHoliday" in item));
          const colors = Array.from(new Set(family.map(item => categoryColor(item.categoryId, item.category?.color))));
          const ring = colors.length > 1
            ? `conic-gradient(${colors.map((color, i) => `${color} ${i / colors.length * 100}% ${(i + 1) / colors.length * 100}%`).join(", ")})`
            : colors[0];
          const selected = selectedDay === cell.dateKey;
          const isToday = cell.dateKey === today;
          const lunar = holiday && !holiday.lunar.startsWith("01/") ? String(Number(holiday.lunar.slice(0, 2))) : cell.lunarLabel;
          const label = formatDisplayDate(cell.dateKey) + " · " + items.map(item => item.text + " (" + lunarOf(item) + " ÂL)").join(", ");
          return (
            <button key={cell.dateKey} type="button" data-event-day={cell.dateKey}
              aria-current={isToday ? "date" : undefined} aria-pressed={selected} aria-label={items.length ? label : formatDisplayDate(cell.dateKey)}
              className={cn("group relative flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg hover:bg-slate-100 focus-visible:outline-amber-500 sm:min-h-[37px]",
                selected && "bg-amber-50 ring-1 ring-inset ring-amber-400")}
              onClick={() => onDay(cell.dateKey)}>
              <span className="grid size-6 max-w-full place-items-center rounded-full p-[2px] text-xs font-bold sm:size-[21px] sm:text-[11px]" style={{ background: ring }}>
                <span className={cn("grid size-full place-items-center rounded-full leading-none",
                  holiday ? holiday.categoryId === "day-off" ? "bg-red-100 text-red-800" : "bg-orange-100 text-orange-800"
                  : isToday ? "bg-slate-900 text-white" : "bg-white text-slate-800")}>{cell.solarDay}</span>
              </span>
              <span className="relative whitespace-nowrap pb-1 text-[10px] leading-none text-slate-500 sm:text-[9px]">
                {lunar}
                {holiday && <span className="absolute bottom-0 left-1/2 size-[3px] -translate-x-1/2 rounded-full" style={{ backgroundColor: holiday.category.color }} />}
              </span>
              {!!items.length && (
                <span role="tooltip" className="pointer-events-none absolute bottom-full z-30 mb-1 hidden w-44 rounded-lg bg-slate-900 px-2.5 py-2 text-left text-xs text-white shadow-lg group-hover:block group-focus-visible:block"
                  style={{ left: "50%", transform: `translateX(-${(index % 7 + 0.5) * 100 / 7}%)` }}>
                  <b>{formatDisplayDate(cell.dateKey)}</b>
                  {items.map(event => <span className="mt-1 block [overflow-wrap:anywhere]" key={event.id}>{event.text} · {lunarOf(event)} ÂL</span>)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
});

function LunarPicker({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const year = Number(value.slice(0, 4));
  const months = useMemo(() => {
    const groups = new Map<string, ReturnType<typeof calendarDates>>();
    for (const entry of calendarDates(year)) {
      const { month, year: lunarYear, leap } = entry.lunar;
      const key = `Tháng ${month}${leap ? " nhuận" : ""}/${lunarYear}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(entry);
    }
    return groups;
  }, [year]);
  const active = Array.from(months.keys()).find(key => months.get(key)!.some(row => row.date === value));
  if (!active) return null;
  const days = months.get(active)!;
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
      <select className={fieldClass} id="family-event-date" aria-label="Ngày âm lịch" value={value} onChange={e => onChange(e.target.value)}>
        {days.map(row => <option key={row.date} value={row.date}>Ngày {row.lunar.day}</option>)}
      </select>
      <select aria-label="Tháng âm lịch" className={cn(fieldClass, "min-w-0")} value={active}
        onChange={e => {
          const day = days.find(row => row.date === value)?.lunar.day;
          const options = months.get(e.target.value)!;
          onChange((options.find(row => row.lunar.day === day) ?? options[0]).date);
        }}>
        {Array.from(months.keys(), key => <option key={key}>{key}</option>)}
      </select>
      <p className="col-span-2 text-xs text-slate-600">Dương lịch {formatDisplayDate(value)}</p>
    </div>
  );
}

function EventItem({ item, today, onEdit }: {
  item: CalendarEvent; today: string; onEdit: (event: GrowthEvent) => void;
}) {
  const days = daysUntil(item.date, today);
  const holiday = "isHoliday" in item;
  const color = holiday ? item.category.color : categoryColor(item.categoryId, item.category?.color);
  const content = <>
    <span className="flex flex-col items-center justify-center border-r border-slate-200 pr-1 text-center">
      <time className="text-sm font-bold tabular-nums" dateTime={item.date}>{displayDay(item.date)}</time>
      <span className="mt-0.5 text-[10px] tabular-nums leading-tight text-slate-600">{lunarOf(item)} ÂL</span>
    </span>
    <span className="min-w-0">
      <span className="mb-1 flex flex-wrap items-center gap-1 text-[10px] font-semibold">
        {holiday && <span className="rounded-full bg-orange-100 px-1.5 py-0.5 text-orange-800">Lễ VN</span>}
        <span className="inline-flex max-w-full items-center gap-1 rounded-full border bg-white px-1.5 py-0.5" style={{ borderColor: color + "80" }}>
          <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
          <span className="break-words">{item.category?.label ?? "Khác"}</span>
        </span>
        <span className={cn("rounded-full px-1.5 py-0.5", days < 0 ? "bg-slate-100 text-slate-600" : days === 0 ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-800")}>
          {days < 0 ? "Đã qua" : days === 0 ? "Hôm nay" : `Còn ${days} ngày`}
        </span>
      </span>
      <span className="block text-sm font-semibold leading-snug text-slate-950 [overflow-wrap:anywhere]">{item.text}</span>
    </span>
  </>;
  const base = "grid w-full grid-cols-[3.75rem_minmax(0,1fr)] gap-2 rounded-lg border border-l-[3px] p-2 text-left";
  return <li>
    {"isHoliday" in item
      ? <div className={cn(base, "border-orange-100 bg-orange-50/60")} style={{ borderLeftColor: color }}>{content}</div>
      : <button type="button" className={cn(base, "bg-white hover:bg-slate-50")} style={{ borderLeftColor: color }} onClick={() => onEdit(item)}>{content}</button>}
  </li>;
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
  const [showHolidays, setShowHolidays] = useState(true);
  const [useLunar, setUseLunar] = useState(false);
  const [monthFilter, setMonthFilter] = useState(0);
  const listPanel = useRef<HTMLElement>(null);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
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
  const holidays = useMemo(() => getVietnamHolidays(year), [year]);
  const { groups, eventsByDate } = useMemo(() => {
    const visible: CalendarEvent[] = showHolidays ? [...yearEvents, ...holidays] : [...yearEvents];
    const text = query.trim().toLocaleLowerCase("vi");
    const groups = new Map<number, CalendarEvent[]>();
    const eventsByDate = new Map<string, CalendarEvent[]>();
    for (const item of visible.sort((a, b) => a.date.localeCompare(b.date))) {
      const month = monthOf(item.date);
      if (categoryFilter === "holidays" ? !("isHoliday" in item)
        : categoryFilter !== "all" && item.categoryId !== categoryFilter) continue;
      if (text && ![item.text, item.category?.label, "note" in item ? item.note : "Lễ Việt Nam"]
        .some(value => value?.toLocaleLowerCase("vi").includes(text))) continue;
      if (!eventsByDate.has(item.date)) eventsByDate.set(item.date, []);
      eventsByDate.get(item.date)!.push(item);
      if (selectedDay ? item.date !== selectedDay : monthFilter && monthFilter !== month) continue;
      if (!groups.has(month)) groups.set(month, []);
      groups.get(month)!.push(item);
    }
    return { groups, eventsByDate };
  }, [yearEvents, holidays, showHolidays, query, categoryFilter, selectedDay, monthFilter]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [year, monthFilter, categoryFilter, query, selectedDay, showHolidays]);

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
    setMonthFilter(0);
    setSelectedDay(null);
    setQuery("");
    setCategoryFilter("all");
    onYearChange(next);
  }

  const selectDay = useCallback((date: string) => {
    setSelectedDay(current => current === date ? null : date);
    setMonthFilter(0);
    if (window.matchMedia("(max-width: 767px)").matches) {
      listPanel.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }, []);

  function filterCategory(id: string) {
    if (id === "holidays") setShowHolidays(true);
    setSelectedDay(null);
    setCategoryFilter(id);
  }

  function openForm(next: EventForm) {
    setUseLunar(false);
    setNewCatOpen(false);
    setNewCatLabel("");
    setNewCatColor(COLOR_PRESETS[0]);
    setConfirmDelete(false);
    setError(null);
    setForm(next);
  }

  function openCreate() {
    const month = monthFilter;
    const fallback = month
      ? `${year}-${String(month).padStart(2, "0")}-01`
      : today.startsWith(year) ? today : `${year}-01-01`;
    openForm({
      date: selectedDay ?? fallback,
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
      setQuery("");
      setCategoryFilter("all");
      setMonthFilter(0);
      setSelectedDay(form.date);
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
    <section className="grid min-w-0 gap-3">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold tracking-tight text-slate-950 sm:text-2xl">Sự kiện gia đình</h1>
        <div className="flex items-center gap-1.5">
          <select aria-label="Chọn năm" className={cn(fieldClass, "text-sm")} onChange={e => changeYear(e.target.value)} value={year}>
            {availableYears.map(option => <option key={option}>{option}</option>)}
          </select>
          <button className={primaryClass} disabled={!categoryList.length || isLoading} onClick={openCreate} type="button">
            <Icon className="size-3.5" name="plus" /> Thêm sự kiện
          </button>
        </div>
      </header>

      <dl aria-label="Tổng quan sự kiện" className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
        {[
          ["Tổng sự kiện", yearEvents.length],
          ["Đã diễn ra", occurred],
          ["Sắp tới 7 ngày", upcoming7],
          ["Sắp tới 30 ngày", upcoming30],
        ].map(([label, value], index) => (
          <div className="min-w-0 rounded-xl border bg-white px-3 py-2 shadow-sm" key={label}>
            <dt className="text-xs font-medium text-slate-600">{label}</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-xl font-bold tabular-nums text-slate-900">
              {summaryUnavailable ? "—" : value}
              {index === 0 && showHolidays && <small className="text-[11px] font-medium text-orange-700">· {holidays.length} ngày lễ VN</small>}
            </dd>
          </div>
        ))}
      </dl>
      {loadError && <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
        {loadError}<button className="shrink-0 font-semibold underline" onClick={onChanged} type="button">Thử lại</button>
      </div>}

      <div aria-label="Lọc theo danh mục" className="flex min-w-0 items-center gap-1.5 overflow-x-auto overscroll-x-contain py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap" role="group">
        <button type="button" role="switch" aria-checked={showHolidays}
          onClick={() => {
            if (showHolidays && categoryFilter === "holidays") setCategoryFilter("all");
            setShowHolidays(!showHolidays);
          }}
          className="mr-1 inline-flex min-h-9 shrink-0 items-center gap-2 whitespace-nowrap text-xs font-semibold">
          <span className={cn("flex h-5 w-9 items-center rounded-full p-0.5 transition-colors", showHolidays ? "bg-orange-600" : "bg-slate-300")}>
            <span className={cn("size-4 rounded-full bg-white shadow-sm transition-transform", showHolidays && "translate-x-4")} />
          </span>
          Hiện ngày lễ VN
        </button>
        <CategoryChip color={SYSTEM_COLORS.other} label="Tất cả" onClick={() => filterCategory("all")} selected={categoryFilter === "all"} />
        <CategoryChip color="#ea580c" label="Lễ Việt Nam" onClick={() => filterCategory("holidays")} selected={categoryFilter === "holidays"} />
        {categoryList.map(category => <CategoryChip color={categoryColor(category.id, category.color)} key={category.id} label={category.label} onClick={() => filterCategory(category.id)} selected={categoryFilter === category.id} />)}
      </div>

      <div className="grid min-w-0 items-start gap-3 md:grid-cols-[minmax(275px,34%)_minmax(0,1fr)]">
        <aside ref={listPanel} className="min-w-0 scroll-mt-20 rounded-xl border bg-white p-2.5 shadow-sm md:sticky md:top-20 lg:top-3">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 border-b pb-2.5">
            <div className="relative min-w-0">
              <Icon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" name="search" />
              <input aria-label="Tìm sự kiện" className={cn(fieldClass, "w-full pl-8")} onChange={e => setQuery(e.target.value)} placeholder="Tìm sự kiện" type="search" value={query} />
            </div>
            <select aria-label="Lọc theo tháng" className={cn(fieldClass, "text-sm")} onChange={e => {
              setMonthFilter(Number(e.target.value));
              setSelectedDay(null);
            }} value={monthFilter}>
              <option value={0}>Tất cả tháng</option>
              {MONTHS.map(month => <option key={month} value={month}>Tháng {month}</option>)}
            </select>
          </div>
          {selectedDay && <div className="mt-2 flex flex-wrap items-center justify-between gap-1 rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-900">
            {formatDisplayDate(selectedDay)}
            <button type="button" className="underline" onClick={() => setSelectedDay(null)}>Xóa lọc ngày</button>
          </div>}
          <div className="max-h-[380px] space-y-3 overflow-y-auto pr-1 [scrollbar-width:thin] md:max-h-[calc(100dvh-13rem)] lg:max-h-[calc(100dvh-9rem)]" ref={listRef}>
            {isLoading && !yearEvents.length && <p className="py-3 text-center text-sm text-slate-500" role="status">Đang tải sự kiện…</p>}
            {!isLoading && !groups.size && <p className="py-6 text-center text-sm text-slate-500">{selectedDay ? "Không có sự kiện phù hợp trong ngày này." : "Không có sự kiện khớp bộ lọc."}</p>}
            {Array.from(groups, ([month, items]) => (
              <section className="pt-2" key={month}>
                <h2 className="mb-1.5 flex items-center justify-between text-sm font-semibold text-slate-700">Tháng {month}</h2>
                <ul className="space-y-1.5">
                  {items.map(item => <EventItem key={item.id} item={item} today={today} onEdit={event => openForm({
                    id: event.id, date: event.date, text: event.text, note: event.note,
                    budgetAmount: event.budgetAmount == null ? "" : String(event.budgetAmount), categoryId: event.categoryId,
                  })} />)}
                </ul>
              </section>
            ))}
          </div>
        </aside>
        <div aria-label={`Lịch năm ${year}`} className="grid min-w-0 grid-cols-1 gap-2 min-[500px]:grid-cols-2 xl:grid-cols-3">
          {MONTHS.map(month => <EventMonth key={month} monthKey={`${year}-${String(month).padStart(2, "0")}`}
            today={today} selectedDay={selectedDay} onDay={selectDay} eventsByDate={eventsByDate} />)}
        </div>
      </div>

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
                <div className="flex items-center justify-between">
                  <label htmlFor="family-event-date">{useLunar ? "Ngày âm lịch" : "Ngày dương lịch"}</label>
                  <button type="button" className="min-h-8 text-xs font-semibold text-amber-800 underline"
                    onClick={() => setUseLunar(!useLunar)}>{useLunar ? "Nhập ngày dương" : "Nhập ngày âm"}</button>
                </div>
                {useLunar ? <LunarPicker value={form.date} onChange={date => updateForm("date", date)} /> : <>
                  <DateField className={cn(fieldClass, "w-full")} id="family-event-date" onChange={date => updateForm("date", date)} required value={form.date} />
                  {form.date && <span className="text-xs font-normal text-slate-600">Âm lịch {lunarFullLabelFromDateKey(form.date)}</span>}
                </>}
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
