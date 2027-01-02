"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { addDays, buildMonthCells, mondayOf, toDateKey, WEEKDAY_HEADERS } from "@/lib/calendar-month";
import { formatDisplayDate } from "@/lib/display-date";
import {
  apiCreateEvent, apiCreateHabit, apiCreatePlanItem, apiCreateTickNote, apiDeleteEvent,
  apiDeletePlanItem, apiDeleteTickNote, apiPutHabitCheck, apiUpdatePlanItem, apiUpdateTickNote,
  apiUpsertDailyLog, fetchGrowthMonth,
  type GrowthDailyLog, type GrowthEventCategory, type GrowthHabitDef,
  type GrowthMember, type GrowthMonthResponse, type GrowthPlanItem, type GrowthWeekData,
} from "@/lib/growth-api";
import { holidaysOnDate } from "@/lib/vietnam-holidays";
import { vietnamToday } from "@/lib/vietnam-date";
import { useGrowthMobileSave } from "./growth-mobile-save";
import { Icon, type IconName } from "./icons";
import { PersonalGrowthDashboard } from "./personal-growth-dashboard";

const TABS = [
  { id: "today", label: "Hôm nay", icon: "home" },
  { id: "habits", label: "Thói quen", icon: "check" },
  { id: "plan", label: "Kế hoạch", icon: "target" },
  { id: "calendar", label: "Lịch", icon: "calendar" },
] as const satisfies ReadonlyArray<{ id: string; label: string; icon: IconName }>;
type Tab = typeof TABS[number]["id"];
type PlanScope = "week" | "month";
const HABIT_DOTS: Record<string, string> = {
  amber: "bg-amber-500", emerald: "bg-emerald-500", sky: "bg-sky-500",
  violet: "bg-violet-500", rose: "bg-rose-500", slate: "bg-slate-500",
};
const PANEL = "min-w-0 rounded-xl border border-slate-200 bg-white p-3";
const INPUT = "min-h-10 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500";
const SMALL_BUTTON = "inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 disabled:opacity-50";
const CHECKBOX = "size-6 shrink-0 accent-emerald-600";

function mobileViewport() { return !window.matchMedia("(min-width: 768px)").matches; }
function serverViewport() { return false; }
function subscribeViewport(notify: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function ResponsiveGrowthDashboard({ defaultMember, initialMonth }: { defaultMember: GrowthMember; initialMonth?: string }) {
  const mobile = useSyncExternalStore(subscribeViewport, mobileViewport, serverViewport);
  return mobile
    ? <div className="md:hidden"><GrowthMobileDashboard member={defaultMember} initialMonth={initialMonth} /></div>
    : <div className="hidden md:contents"><PersonalGrowthDashboard defaultMember={defaultMember} initialMonth={initialMonth} /></div>;
}

function parseDate(date: string) { return new Date(`${date}T12:00:00`); }
function weekOf(date: string) { return toDateKey(mondayOf(parseDate(date))); }
function shiftDate(date: string, days: number) { return toDateKey(addDays(parseDate(date), days)); }
function dateIndex(date: string) { return (parseDate(date).getDay() + 6) % 7; }
function shortDate(date: string) { return `${date.slice(8, 10)}/${date.slice(5, 7)}`; }
function emptyDay(date: string): GrowthDailyLog {
  return {
    date, dayLabel: WEEKDAY_HEADERS[dateIndex(date)], reflection: "", tickNotes: [],
    top5Tasks: Array.from({ length: 5 }, (_, index) => ({ id: `slot-${index + 1}`, text: "", isCompleted: false })),
  };
}

function streakFor(habit: GrowthHabitDef, selectedDate: string, month: GrowthMonthResponse["months"][string] | undefined) {
  const monthKey = selectedDate.slice(0, 7);
  let streak = 0;
  for (let cursor = selectedDate; cursor.startsWith(monthKey); cursor = shiftDate(cursor, -1)) {
    if (!month?.weeks[weekOf(cursor)]?.habitChecks[habit.id]?.[dateIndex(cursor)]) break;
    streak++;
  }
  return streak;
}

function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  const percent = total ? Math.round(done / total * 100) : 0;
  return (
    <div className="grid gap-1.5">
      <div className="flex justify-between gap-2 text-sm font-semibold text-slate-800">
        <span>{label}</span><span className="text-emerald-700">{percent}%</span>
      </div>
      <progress aria-label={label} className="h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-slate-100 [&::-webkit-progress-value]:bg-emerald-500 [&::-moz-progress-bar]:bg-emerald-500" max={100} value={percent} />
    </div>
  );
}

function QuickAdd({ label, text, onText, onAdd }: { label: string; text: string; onText: (value: string) => void; onAdd: () => void }) {
  return (
    <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); onAdd(); }}>
      <input aria-label={label} className={`${INPUT} flex-1`} maxLength={500} onChange={(event) => onText(event.target.value)} placeholder={label} value={text} />
      <button className={SMALL_BUTTON} disabled={!text.trim()} type="submit">Thêm</button>
    </form>
  );
}

function GrowthMobileDashboard({ member, initialMonth }: { member: GrowthMember; initialMonth?: string }) {
  const today = vietnamToday();
  const [date, setDate] = useState(initialMonth && !today.startsWith(initialMonth) ? initialMonth + "-01" : today);
  const [tab, setTab] = useState<Tab>("today");
  const [scope, setScope] = useState<PlanScope>("week");
  const [calendarMonth, setCalendarMonth] = useState(initialMonth ?? today.slice(0, 7));
  const [eventDate, setEventDate] = useState<string | null>(null);
  const [cache, setCache] = useState<Record<string, GrowthMonthResponse>>({});
  const [loadErrors, setLoadErrors] = useState<Record<string, string>>({});
  const loadingMonths = useRef(new Set<string>());
  const sequence = useRef(0);
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [planInputs, setPlanInputs] = useState<Record<string, string>>({});
  const [planTextDrafts, setPlanTextDrafts] = useState<Record<string, string>>({});
  const [habitName, setHabitName] = useState("");
  const [eventText, setEventText] = useState("");
  const [eventCategory, setEventCategory] = useState("other");
  const [eventCategories, setEventCategories] = useState<GrowthEventCategory[]>([]);
  const [notice, setNotice] = useState("");
  const { status, queue } = useGrowthMobileSave();

  const monthKey = date.slice(0, 7);
  const weekStart = weekOf(date);
  const dayIndex = dateIndex(date);
  const weekDates = WEEKDAY_HEADERS.map((label, index) => ({ label, date: shiftDate(weekStart, index) }));
  const month = cache[monthKey]?.months[monthKey];
  const week = month?.weeks[weekStart];
  const day = week?.weeklyLog.find((log) => log.date === date) ?? emptyDay(date);
  const habits = month?.habits ?? [];
  const plan = (scope === "week" ? week?.weeklyPlan : month?.monthlyPlan) ?? [];
  const planKey = scope === "week" ? `${monthKey}:${weekStart}` : monthKey;
  const viewingMonth = tab === "calendar" ? calendarMonth : monthKey;
  const monthEvents = cache[calendarMonth]?.events ?? [];
  const events = eventDate ? monthEvents.filter((event) => event.date === eventDate) : monthEvents;
  const eventDates = new Set(monthEvents.map((event) => event.date));
  const holidays = eventDate ? holidaysOnDate(eventDate) : [];
  const monthCells = useMemo(() => buildMonthCells(calendarMonth), [calendarMonth]);
  const habitDone = habits.reduce((sum, habit) => sum + (week?.habitChecks[habit.id]?.filter(Boolean).length ?? 0), 0);

  const loadMonth = useCallback(async (key: string) => {
    if (loadingMonths.current.has(key)) return;
    loadingMonths.current.add(key);
    setLoadErrors((current) => ({ ...current, [key]: "" }));
    try {
      const data = await fetchGrowthMonth(key, member);
      setCache((current) => ({ ...current, [key]: data }));
    } catch {
      setLoadErrors((current) => ({ ...current, [key]: "Không tải được dữ liệu tháng này." }));
    } finally {
      loadingMonths.current.delete(key);
    }
  }, [member]);

  useEffect(() => {
    if (!cache[viewingMonth] && !loadErrors[viewingMonth]) void loadMonth(viewingMonth);
  }, [cache, loadErrors, loadMonth, viewingMonth]);

  const calendarOpen = tab === "calendar";
  useEffect(() => {
    if (!calendarOpen || eventCategories.length) return;
    const controller = new AbortController();
    void fetch("/api/growth/event-categories", { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data: { categories?: GrowthEventCategory[] } | null) => {
        if (!controller.signal.aborted && Array.isArray(data?.categories)) setEventCategories(data.categories);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [calendarOpen, eventCategories.length]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function patchMonth(key: string, patch: (bundle: GrowthMonthResponse) => GrowthMonthResponse) {
    setCache((current) => current[key] ? { ...current, [key]: patch(current[key]) } : current);
  }

  function patchMonthData(key: string, patch: (data: GrowthMonthResponse["months"][string]) => GrowthMonthResponse["months"][string]) {
    patchMonth(key, (bundle) => ({ ...bundle, months: { ...bundle.months, [key]: patch(bundle.months[key]) } }));
  }

  function patchWeek(key: string, start: string, patch: (data: GrowthWeekData) => GrowthWeekData) {
    patchMonthData(key, (data) => {
      const existing = data.weeks[start] ?? { weekStart: start, weeklyLog: [], habitChecks: {}, weeklyPlan: [] };
      return { ...data, weeks: { ...data.weeks, [start]: patch(existing) } };
    });
  }

  function patchDay(key: string, patch: (log: GrowthDailyLog) => GrowthDailyLog) {
    patchWeek(key.slice(0, 7), weekOf(key), (data) => {
      const existing = data.weeklyLog.find((log) => log.date === key);
      const weeklyLog = existing
        ? data.weeklyLog.map((log) => log.date === key ? patch(log) : log)
        : [...data.weeklyLog, patch(emptyDay(key))];
      return { ...data, weeklyLog };
    });
  }

  function setDayField<K extends "top5Tasks" | "reflection">(field: K, value: GrowthDailyLog[K], delay = 0) {
    patchDay(date, (log) => ({ ...log, [field]: value }));
    queue.save(`day:${date}:${field}`, async () => {
      await apiUpsertDailyLog({ member, date, [field]: value });
    }, delay);
  }

  function addNote(value: string) {
    const text = value.trim();
    if (!text) return;
    queue.save(`new-note:${++sequence.current}`, async () => {
      const { note } = await apiCreateTickNote({ member, date, text });
      patchDay(date, (log) => ({ ...log, tickNotes: [...log.tickNotes, note] }));
    });
    setNoteInputs((current) => ({ ...current, [date]: "" }));
  }

  function changeNote(id: string, completed: boolean) {
    patchDay(date, (log) => ({ ...log, tickNotes: log.tickNotes.map((note) => note.id === id ? { ...note, isCompleted: completed } : note) }));
    queue.save(`note:${id}`, async () => { await apiUpdateTickNote(id, { isCompleted: completed }); });
  }

  function deleteNote(id: string) {
    queue.discard(`note:${id}`);
    patchDay(date, (log) => ({ ...log, tickNotes: log.tickNotes.filter((note) => note.id !== id) }));
    queue.save(`delete-note:${id}`, async () => { await apiDeleteTickNote(id); });
  }

  function changeHabit(id: string, completed: boolean) {
    patchWeek(monthKey, weekStart, (data) => {
      const checks = Array.from({ length: 7 }, (_, index) => index === dayIndex ? completed : Boolean(data.habitChecks[id]?.[index]));
      return { ...data, habitChecks: { ...data.habitChecks, [id]: checks } };
    });
    queue.save(`habit:${id}:${weekStart}:${dayIndex}`, async () => {
      await apiPutHabitCheck({ habitId: id, weekStart, dayIndex, completed });
    });
  }

  function addHabit() {
    const name = habitName.trim();
    if (!name) return;
    queue.save(`new-habit:${++sequence.current}`, async () => {
      const { habit } = await apiCreateHabit({ member, month: monthKey, name });
      patchMonthData(monthKey, (data) => ({ ...data, habits: [...data.habits, habit] }));
    });
    setHabitName("");
  }

  function patchPlan(patch: (items: GrowthPlanItem[]) => GrowthPlanItem[]) {
    if (scope === "week") patchWeek(monthKey, weekStart, (data) => ({ ...data, weeklyPlan: patch(data.weeklyPlan) }));
    else patchMonthData(monthKey, (data) => ({ ...data, monthlyPlan: patch(data.monthlyPlan) }));
  }

  function addPlan() {
    const text = (planInputs[planKey] ?? "").trim();
    if (!text) return;
    queue.save(`new-plan:${++sequence.current}`, async () => {
      const { item } = await apiCreatePlanItem({ member, scope, month: monthKey, weekStart: scope === "week" ? weekStart : null, text });
      patchPlan((items) => [...items, item]);
    });
    setPlanInputs((current) => ({ ...current, [planKey]: "" }));
  }

  function changePlanText(item: GrowthPlanItem, text: string, delay: number) {
    setPlanTextDrafts((current) => ({ ...current, [item.id]: text }));
    const trimmed = text.trim();
    if (!trimmed) return;
    queue.save(`plan-text:${item.id}`, async () => {
      await apiUpdatePlanItem(item.id, { text: trimmed });
      patchPlan((items) => items.map((entry) => entry.id === item.id ? { ...entry, text: trimmed } : entry));
    }, delay);
  }

  function changePlanCheck(id: string, completed: boolean) {
    patchPlan((items) => items.map((item) => item.id === id ? { ...item, isCompleted: completed } : item));
    queue.save(`plan-check:${id}`, async () => { await apiUpdatePlanItem(id, { isCompleted: completed }); });
  }

  function deletePlan(id: string) {
    queue.discard(`plan-check:${id}`);
    queue.discard(`plan-text:${id}`);
    patchPlan((items) => items.filter((item) => item.id !== id));
    queue.save(`delete-plan:${id}`, async () => { await apiDeletePlanItem(id); });
  }

  function sendPlanToDay(text: string) {
    const slot = day.top5Tasks.findIndex((task) => !task.text.trim());
    if (slot < 0) addNote(text);
    else setDayField("top5Tasks", day.top5Tasks.map((task, index) => index === slot ? { ...task, text, isCompleted: false } : task));
    setNotice(slot < 0 ? "Đã chuyển sang Việc vặt." : "Đã chuyển vào Top 5.");
    changeTab("today");
  }

  function changeTab(next: Tab) {
    setTab(next);
    if (next === "calendar" && tab !== "calendar") {
      setCalendarMonth(monthKey);
      setEventDate(null);
    }
    if (next !== tab) window.scrollTo({ top: 0, behavior: "instant" });
  }

  function selectDate(next: string) {
    setDate(next);
    if (tab === "calendar") {
      setCalendarMonth(next.slice(0, 7));
      setEventDate(next);
      setEventText("");
    }
  }

  function changeCalendarMonth(delta: number) {
    const cursor = parseDate(`${calendarMonth}-01`);
    cursor.setMonth(cursor.getMonth() + delta);
    setCalendarMonth(toDateKey(cursor).slice(0, 7));
    setEventDate(null);
    setEventText("");
  }

  function addEvent() {
    const text = eventText.trim();
    if (!eventDate || !text) return;
    queue.save(`new-event:${++sequence.current}`, async () => {
      const { event } = await apiCreateEvent({ member, date: eventDate, text, categoryId: eventCategory });
      patchMonth(calendarMonth, (bundle) => ({
        ...bundle, events: [...bundle.events, event].sort((a, b) => a.date.localeCompare(b.date)),
      }));
    });
    setEventText("");
  }

  const badge = status.failed ? "Chưa lưu hết" : status.pending ? "Đang lưu…" : status.savedAt ? `Đã lưu lúc ${status.savedAt}` : "Tự động lưu";

  return (
    <div className="min-w-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-16 z-10 border-b border-slate-200 bg-[#fffaf3] px-3 pb-2 pt-2">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <h1 className="text-lg font-bold tracking-tight text-slate-950">Lịch hằng ngày</h1>
          <span aria-live="polite" className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold ${status.failed ? "bg-rose-100 text-rose-800" : status.pending ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-800"}`}>
            {!status.pending && !status.failed && <Icon className="size-3.5" name="check" />}{badge}
          </span>
        </div>
        <div className="my-1 flex items-center justify-between gap-2">
          <button aria-label="Tuần trước" className="grid size-8 place-items-center rounded-md border border-slate-200 bg-white" onClick={() => selectDate(shiftDate(date, -7))} type="button"><Icon className="size-4 rotate-180" name="chevronRight" /></button>
          <button aria-label="Về hôm nay" className="min-h-8 px-2 text-xs font-semibold tabular-nums text-slate-700" onClick={() => selectDate(today)} type="button">{shortDate(weekStart)} – {shortDate(weekDates[6].date)}</button>
          <button aria-label="Tuần sau" className="grid size-8 place-items-center rounded-md border border-slate-200 bg-white" onClick={() => selectDate(shiftDate(date, 7))} type="button"><Icon className="size-4" name="chevronRight" /></button>
        </div>
        <div aria-label="Chọn ngày trong tuần" className="grid grid-cols-7 gap-1" role="group">
          {weekDates.map(({ label, date: key }) => (
            <button aria-current={key === today ? "date" : undefined} aria-label={`${label}, ${formatDisplayDate(key)}${key === today ? ", hôm nay" : ""}`} aria-pressed={key === date} className={`grid min-h-11 min-w-0 place-content-center rounded-lg border text-center leading-tight ${key === date ? "border-slate-900 bg-slate-900 text-white" : key === today ? "border-emerald-600 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-700"} ${key === today && key === date ? "ring-2 ring-inset ring-emerald-400" : ""}`} key={key} onClick={() => selectDate(key)} type="button">
              <span className="text-[10px] font-semibold">{label}</span><span className="text-sm font-bold tabular-nums">{key.slice(8)}</span>
            </button>
          ))}
        </div>
      </header>

      <section aria-label={TABS.find((item) => item.id === tab)?.label} className="grid min-w-0 gap-3 px-3 pt-3">
        {status.failed && <div className="flex items-center justify-between gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">Có thay đổi chưa lưu.<button className="shrink-0 font-semibold underline" onClick={() => queue.retry()} type="button">Thử lại</button></div>}
        {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{notice}</p>}
        {loadErrors[viewingMonth] ? (
          <div className={PANEL} role="alert">{loadErrors[viewingMonth]} <button className="font-semibold underline" onClick={() => void loadMonth(viewingMonth)} type="button">Thử lại</button></div>
        ) : !cache[viewingMonth] ? <p className="px-1 py-4 text-sm text-slate-600" role="status">Đang tải dữ liệu…</p> : null}

        {tab === "today" && month && (
          <>
            <section className={`${PANEL} grid gap-2`}>
              <h2 className="text-sm font-bold">Top 5 việc quan trọng</h2>
              {day.top5Tasks.map((task, index) => (
                <div className="flex min-w-0 items-center gap-2" key={task.id}>
                  <label className="grid size-10 shrink-0 place-items-center rounded-lg bg-slate-50">
                    <input aria-label={`Hoàn thành việc ${index + 1}`} checked={task.isCompleted} className={CHECKBOX} disabled={!task.text.trim()} onChange={(event) => setDayField("top5Tasks", day.top5Tasks.map((row) => row.id === task.id ? { ...row, isCompleted: event.target.checked } : row))} type="checkbox" />
                  </label>
                  <input aria-label={`Việc quan trọng ${index + 1}`} className={`${INPUT} flex-1 ${task.isCompleted ? "text-slate-500 line-through" : ""}`} key={`${date}:${task.id}`} onChange={(event) => setDayField("top5Tasks", day.top5Tasks.map((row) => row.id === task.id ? { ...row, text: event.target.value, isCompleted: Boolean(event.target.value.trim()) && row.isCompleted } : row), 500)} onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      setDayField("top5Tasks", day.top5Tasks);
                    }
                  }} placeholder={`Việc ${index + 1}`} value={task.text} />
                </div>
              ))}
            </section>
            <section className={`${PANEL} grid gap-2`}>
              <h2 className="text-sm font-bold">Tick-notes · Việc vặt</h2>
              {day.tickNotes.map((note) => (
                <div className="flex min-w-0 items-center gap-2" key={note.id}>
                  <label className="flex min-h-10 min-w-0 flex-1 items-center gap-2">
                    <input checked={note.isCompleted} className={CHECKBOX} onChange={(event) => changeNote(note.id, event.target.checked)} type="checkbox" />
                    <span className={`min-w-0 break-words text-sm ${note.isCompleted ? "text-slate-500 line-through" : ""}`}>{note.text}</span>
                  </label>
                  <button aria-label={`Xóa việc vặt: ${note.text}`} className="grid size-10 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-rose-50" onClick={() => deleteNote(note.id)} type="button"><Icon className="size-4" name="trash" /></button>
                </div>
              ))}
              <QuickAdd label="Thêm việc vặt" onAdd={() => addNote(noteInputs[date] ?? "")} onText={(text) => setNoteInputs((current) => ({ ...current, [date]: text }))} text={noteInputs[date] ?? ""} />
            </section>
            <label className={`${PANEL} grid gap-2 text-sm font-bold`}>
              Daily reflection
              <textarea className={`${INPUT} min-h-20 font-normal py-2`} key={date} maxLength={5000} onChange={(event) => setDayField("reflection", event.target.value, 500)} placeholder="Ghi lại vài dòng về ngày này" rows={3} value={day.reflection} />
            </label>
          </>
        )}

        {tab === "habits" && month && (
          <>
            <div className={PANEL}><Progress done={habitDone} label="Hoàn thành tuần" total={habits.length * 7} /></div>
            <div className="grid gap-2">
              {habits.map((habit) => {
                const streak = streakFor(habit, date, month);
                return (
                  <label className={`${PANEL} flex min-h-14 items-center gap-2 py-1.5`} key={habit.id}>
                    <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${HABIT_DOTS[habit.color] ?? HABIT_DOTS.slate}`} />
                    <span className="min-w-0 flex-1 break-words text-sm font-semibold">{habit.name}</span>
                    <span aria-label={`Chuỗi ${streak} ngày`} className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">🔥 {streak} ngày</span>
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-slate-50">
                      <input aria-label={`Đánh dấu ${habit.name}`} checked={Boolean(week?.habitChecks[habit.id]?.[dayIndex])} className={`${CHECKBOX} size-7`} onChange={(event) => changeHabit(habit.id, event.target.checked)} type="checkbox" />
                    </span>
                  </label>
                );
              })}
            </div>
            <details className={PANEL}>
              <summary className="cursor-pointer text-sm font-semibold">Thêm thói quen</summary>
              <div className="mt-2"><QuickAdd label="Tên thói quen" onAdd={addHabit} onText={setHabitName} text={habitName} /></div>
            </details>
          </>
        )}

        {tab === "plan" && month && (
          <>
            <div className={`${PANEL} grid gap-3`}>
              <div aria-label="Phạm vi kế hoạch" className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1" role="group">
                {(["week", "month"] as const).map((key) => (
                  <button aria-pressed={scope === key} className={`min-h-9 rounded-md text-sm font-semibold ${scope === key ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"}`} key={key} onClick={() => setScope(key)} type="button">{key === "week" ? "Tuần" : "Tháng"}</button>
                ))}
              </div>
              <Progress done={plan.filter((item) => item.isCompleted).length} label={scope === "week" ? "Hoàn thành kế hoạch tuần" : "Hoàn thành kế hoạch tháng"} total={plan.length} />
            </div>
            <div className={`${PANEL} grid gap-2`}>
              {plan.length === 0 && <p className="text-sm text-slate-500">Chưa có mục kế hoạch.</p>}
              {plan.map((item) => {
                const text = planTextDrafts[item.id] ?? item.text;
                return (
                  <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 rounded-lg border border-slate-100 p-1.5" key={item.id}>
                    <label className="grid size-9 shrink-0 place-items-center"><input aria-label={`Hoàn thành ${item.text}`} checked={item.isCompleted} className={CHECKBOX} onChange={(event) => changePlanCheck(item.id, event.target.checked)} type="checkbox" /></label>
                    <input aria-label="Nội dung kế hoạch" className="min-h-10 min-w-0 rounded-md px-1 text-base focus-visible:outline-amber-500" maxLength={500} onBlur={() => {
                      if (!text.trim()) setPlanTextDrafts((current) => ({ ...current, [item.id]: item.text }));
                    }} onChange={(event) => changePlanText(item, event.target.value, 500)} onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        changePlanText(item, text, 0);
                      }
                    }} value={text} />
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button className={`${SMALL_BUTTON} border-emerald-200 bg-emerald-50 px-1.5 text-emerald-800`} disabled={!text.trim()} onClick={() => sendPlanToDay(text.trim())} type="button">→ Hôm nay</button>
                      <button aria-label={`Xóa kế hoạch: ${item.text}`} className="grid h-10 w-7 place-items-center text-slate-500" onClick={() => deletePlan(item.id)} type="button"><Icon className="size-4" name="trash" /></button>
                    </div>
                  </div>
                );
              })}
              <QuickAdd label="Thêm mục kế hoạch" onAdd={addPlan} onText={(text) => setPlanInputs((current) => ({ ...current, [planKey]: text }))} text={planInputs[planKey] ?? ""} />
            </div>
          </>
        )}

        {tab === "calendar" && (
          <>
            <section className={PANEL}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <button aria-label="Tháng trước" className={SMALL_BUTTON} onClick={() => changeCalendarMonth(-1)} type="button"><Icon className="size-4 rotate-180" name="chevronRight" /></button>
                <h2 className="text-sm font-bold">Tháng {Number(calendarMonth.slice(5))}/{calendarMonth.slice(0, 4)}</h2>
                <button aria-label="Tháng sau" className={SMALL_BUTTON} onClick={() => changeCalendarMonth(1)} type="button"><Icon className="size-4" name="chevronRight" /></button>
              </div>
              <div aria-hidden="true" className="grid grid-cols-7 text-center text-xs font-semibold text-slate-500">
                {WEEKDAY_HEADERS.map((label) => <span key={label}>{label}</span>)}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-0.5">
                {monthCells.map((cell) => {
                  const hasEvents = cell.inMonth && eventDates.has(cell.dateKey);
                  const active = eventDate === cell.dateKey;
                  return (
                    <button aria-current={cell.dateKey === today ? "date" : undefined} aria-label={`${formatDisplayDate(cell.dateKey)}, âm lịch ${cell.lunarLabel}${hasEvents ? ", có sự kiện" : ""}`} aria-pressed={active} className={`relative grid min-h-11 min-w-0 content-center justify-items-center rounded-lg leading-tight ${active ? "bg-slate-900 text-white" : cell.dateKey === today ? "bg-emerald-50 text-emerald-900" : "text-slate-800"} disabled:opacity-35`} disabled={!cell.inMonth} key={cell.dateKey} onClick={() => { setEventDate(active ? null : cell.dateKey); setEventText(""); }} type="button">
                      <span className="text-sm font-semibold">{cell.solarDay}</span>
                      <span className={`text-[10px] ${active ? "text-slate-200" : "text-slate-500"}`}>{cell.lunarLabel}</span>
                      {hasEvents && <span aria-hidden="true" className="absolute bottom-0.5 size-1.5 rounded-full bg-rose-500" />}
                    </button>
                  );
                })}
              </div>
            </section>
            <section className={`${PANEL} grid gap-2`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold">Sự kiện tháng{eventDate ? ` · ${shortDate(eventDate)}` : ""}</h2>
                {eventDate && <button className="min-h-9 shrink-0 text-xs font-semibold text-slate-600 underline" onClick={() => setEventDate(null)} type="button">Cả tháng</button>}
              </div>
              {holidays.map((holiday) => <p className="rounded-lg bg-rose-50 px-2 py-1.5 text-sm font-medium text-rose-800" key={holiday.name}>{holiday.name}</p>)}
              {cache[calendarMonth] && events.length === 0 && <p className="text-sm text-slate-500">Chưa có sự kiện.</p>}
              {events.map((event) => (
                <div className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5" key={event.id}>
                  <time className="shrink-0 text-xs font-bold text-slate-500" dateTime={event.date}>{shortDate(event.date)}</time>
                  <span className="min-w-0 flex-1 break-words text-sm font-semibold">{event.text}</span>
                  <button aria-label={`Xóa sự kiện: ${event.text}`} className="grid size-9 shrink-0 place-items-center text-slate-500" onClick={() => {
                    if (!window.confirm("Xóa sự kiện này?")) return;
                    queue.save(`delete-event:${event.id}`, async () => {
                      await apiDeleteEvent(event.id);
                      patchMonth(calendarMonth, (bundle) => ({ ...bundle, events: bundle.events.filter((item) => item.id !== event.id) }));
                    });
                  }} type="button"><Icon className="size-4" name="trash" /></button>
                </div>
              ))}
              {eventDate && cache[calendarMonth] && (
                <details>
                  <summary className="cursor-pointer py-1 text-sm font-semibold">Thêm sự kiện ngày {shortDate(eventDate)}</summary>
                  <div className="mt-2 grid gap-2">
                    {eventCategories.length > 0 && <select aria-label="Danh mục sự kiện" className={INPUT} onChange={(event) => setEventCategory(event.target.value)} value={eventCategory}>{eventCategories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select>}
                    <QuickAdd label="Tên sự kiện" onAdd={addEvent} onText={setEventText} text={eventText} />
                  </div>
                </details>
              )}
            </section>
          </>
        )}
      </section>

      <nav aria-label="Các tab lịch hằng ngày" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 gap-1 border-t border-slate-200 bg-white px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
        {TABS.map(({ id, label, icon }) => (
          <button aria-pressed={tab === id} className={`grid min-h-12 min-w-0 justify-items-center content-center gap-0.5 rounded-lg text-[11px] font-semibold ${tab === id ? "bg-slate-900 text-white" : "text-slate-600"}`} key={id} onClick={() => changeTab(id)} type="button">
            <Icon className="size-[18px]" name={icon} />{label}
          </button>
        ))}
      </nav>
    </div>
  );
}
