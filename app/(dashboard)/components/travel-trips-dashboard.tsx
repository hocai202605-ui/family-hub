"use client";

import { useEffect, useState } from "react";
import { CalendarDays, CalendarClock, CheckSquare, MapPinned, MountainSnow, Palmtree, Plane, Plus, Tent, Users, Wallet, ReceiptText } from "lucide-react";
import { vietnamToday } from "@/lib/vietnam-date";
import { dateSpan, money, packing, percent, spent, tripSummary, type CategoryOption, type Change, type Trip, type TripInfo } from "@/lib/travel/trips";
import { Bar, card, pill, primary, secondary, Status, strip, TripForm } from "./travel-trip-ui";
import { TripDetails } from "./travel-trip-details";

const endpoint = "/api/travel/trips";
const filters = ["Tất cả chuyến đi", "Sắp đi", "Lên kế hoạch", "Đã hoàn thành"];
async function request(path: string, method = "GET", body?: unknown) {
  const response = await fetch(endpoint + path, {
    cache: "no-store", method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Không thể lưu thay đổi.");
  return payload;
}

export function TravelTripsDashboard() {
  const today = vietnamToday();
  const [year, setYear] = useState(today.slice(0, 4));
  const [filter, select] = useState(filters[0]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [categories, setCategories] = useState<CategoryOption[] | null>(null);
  const [selected, setSelected] = useState("");
  const [form, showForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, reload] = useState(0);
  const trip = trips.find(t => t.id === selected);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    setError("");
    setTrips([]);
    request("?year=" + year).then(data => {
      if (active) { setTrips(data.trips); setCategories(data.categories); }
    }).catch(e => { if (active) { setLoadFailed(true); setError(e.message); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [year, retry]);

  async function persist(info?: TripInfo, change?: Change) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      const updated: Trip = trip
        ? await request("", "PATCH", { id: trip.id, revision: trip.revision, change: change ?? { type: "info", info } })
        : await request("", "POST", info);
      const target = updated.start.slice(0, 4);
      if (target !== year) { setSelected(""); setYear(target); }
      else setTrips(list => [...list.filter(t => t.id !== updated.id), updated].sort((a,b) => a.start.localeCompare(b.start)));
      if (info) { showForm(false); select(filters[0]); }
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được chuyến đi.");
      return false;
    } finally { setBusy(false); }
  }

  const stats = tripSummary(trips, today);
  const tiles = [
    { label: "Chuyến đi trong năm", value: trips.length, hint: stats.upcoming + " sắp đi · " + stats.planning + " lên kế hoạch", icon: MapPinned, color: "text-teal-700" },
    { label: "Ngân sách du lịch", value: money(stats.budget), hint: "Trích từ lọ Hưởng thụ", icon: Wallet, color: "text-amber-600" },
    { label: "Đã chi thực tế", value: money(stats.actual), hint: "Còn lại: " + money(stats.budget - stats.actual), icon: ReceiptText, color: "text-indigo-600" },
    { label: "Chuyến đi sắp tới", value: stats.next?.title ?? "Chưa có lịch", hint: stats.next ? (stats.remainingDays ? "Còn " + stats.remainingDays + " ngày" : "Khởi hành hôm nay") : "Chọn trạng thái Sắp đi", icon: CalendarClock, color: "text-rose-600" },
  ];
  const visible = trips.filter(t => filter === filters[0] || t.status === filter);
  return <div className="min-h-screen min-w-0 bg-[#FFFDF7] p-3 text-slate-900 md:p-5">
    <div className="mx-auto max-w-[1440px] space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold md:text-2xl">Du lịch gia đình {year}</h1>
          <p className="mt-1 text-sm text-slate-500">Lên lịch, chuẩn bị hành lý và lưu kỷ niệm của cả nhà.</p>
        </div>
        <div className="flex items-center gap-2">
          <select aria-label="Chọn năm" className={secondary} value={year} onChange={e => { setYear(e.target.value); select(filters[0]); }}>
            {Array.from({ length: 11 }, (_, i) => Number(year) - 5 + i).filter(y => y >= 1000 && y <= 9999).map(y => <option key={y}>{y}</option>)}
          </select>
          <button className={primary} disabled={loading || loadFailed} onClick={() => { setError(""); showForm(true); }}><Plus size={16} />Thêm chuyến đi</button>
        </div>
      </header>
      {error && !trip && !form && <div role="alert" className={card + " text-sm text-rose-700"}>{error} <button className={secondary} onClick={() => reload(retry + 1)}>Thử lại</button></div>}
      {loading ? <p role="status" className={card}>Đang tải chuyến đi…</p> : !loadFailed ? <>
        <section className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          {tiles.map(({ icon: Icon, color, value, label, hint }) => <article className={card + " space-y-2"} key={label}>
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600"><Icon size={17} className={"shrink-0 " + color} />{label}</div>
            <p className="break-words text-base font-bold tabular-nums xl:text-xl">{value}</p>
            <p className="break-words text-xs text-slate-500">{hint}</p>
          </article>)}
        </section>
        <section className="space-y-3">
          <h2 className="font-bold">Danh sách chuyến đi <span className="text-sm font-normal text-slate-500">({visible.length})</span></h2>
          <div className={strip}>{filters.map(f => <button key={f} aria-pressed={filter === f} className={pill} onClick={() => select(f)}>{f}</button>)}</div>
          {!visible.length && <div className={card + " py-10 text-center"}>
            <Plane className="mx-auto mb-3 text-teal-600" size={32} />
            <p className="text-sm text-slate-600">{trips.length ? "Chưa có chuyến đi ở trạng thái này." : "Chưa có chuyến đi trong năm " + year + "."}</p>
            <button className={secondary + " mt-3"} onClick={() => trips.length ? select(filters[0]) : showForm(true)}>{trips.length ? "Xem tất cả" : "Lên kế hoạch đầu tiên"}</button>
          </div>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visible.map(t => <TripCard key={t.id} trip={t} open={() => setSelected(t.id)} />)}
          </div>
        </section>
      </> : null}
      {trip && <TripDetails key={trip.id} trip={trip} categories={categories} save={change => persist(undefined, change)}
        busy={busy} error={form ? "" : error} edit={() => { setError(""); showForm(true); }} close={() => { setError(""); setSelected(""); }} />}
      {form && <TripForm initial={trip} date={today.startsWith(year) ? today : year + "-01-01"} busy={busy} error={error}
        close={() => { if (!busy) { setError(""); showForm(false); } }} submit={info => persist(info)} />}
    </div>
  </div>;
}

function TripCard({ trip, open }: { trip: Trip; open: () => void }) {
  const actual = spent(trip);
  const rate = percent(actual, trip.budget);
  const { count, total } = packing(trip);
  const [Icon, tone] = /biển|đảo|nẵng|trang|phú quốc/i.test(trip.title) ? [Palmtree, "bg-sky-50 text-sky-700"] as const
    : /núi|sa pa|lạt|giang/i.test(trip.title) ? [MountainSnow, "bg-emerald-50 text-emerald-700"] as const
    : /trại|camp/i.test(trip.title) ? [Tent, "bg-orange-50 text-orange-700"] as const : [Plane, "bg-indigo-50 text-indigo-700"] as const;
  return <button onClick={open} className={card + " flex flex-col gap-3 text-left transition hover:border-teal-400 hover:shadow-md"}>
    <span className="flex w-full items-center justify-between"><Icon size={40} className={"rounded-xl p-2 " + tone} /><Status value={trip.status} /></span>
    <strong className="w-full flex-1 break-words text-lg">{trip.title}</strong>
    <span className="flex items-center gap-2 text-xs text-slate-600"><CalendarDays size={15} />{dateSpan(trip)}</span>
    <span className="flex items-center gap-2 text-xs text-slate-600"><Users size={15} />{trip.members.join(" · ")}</span>
    <div className="w-full space-y-2 border-t border-[#EFE8D8] pt-3 text-xs">
      <div className="flex flex-wrap justify-between gap-1"><span>Đã chi / Dự kiến</span><b className={actual > trip.budget ? "text-rose-700" : "text-teal-700"}>{trip.budget ? rate + "%" : "Chưa đặt"}</b></div>
      <Bar value={rate} />
      <div className="break-words tabular-nums"><b>{money(actual)}</b> / {money(trip.budget)}</div>
    </div>
    <span className="flex items-center gap-1.5 text-xs font-medium text-teal-800"><CheckSquare size={15} />Checklist · {count}/{total} xong</span>
  </button>;
}
