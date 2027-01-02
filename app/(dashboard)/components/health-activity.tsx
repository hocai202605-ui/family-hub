import { Activity, ChevronLeft, ChevronRight, Droplets, Footprints, Medal, Moon, Pencil, Plus, Scale, Trash2, Zap } from "lucide-react";
import { colors, initialHabits, shiftMonth, sleepMinutes, sports, summarize } from "@/lib/health";
import { Dot, Filters, Progress, formatDate, hours, number, panel, subtle, type PanelProps } from "./health-ui";

type Props = PanelProps & { month: string; today: string; changeMonth: (month: string) => void };

export function HealthActivity({ data, busy, open, save, today, month, changeMonth, filter, select }: Props) {
  const { entries: recorded, flagged, habitCounts, active, total, counts, km, best, average } = summarize(data.days, month);
  const { runGoal, waterGoal, bedtime, wakeTime } = data.profile;
  const water = (data.days.find(d => d.date === today)?.waterQuarters ?? 0) / 4;
  const year = month.slice(0, 4);
  const offset = (new Date(month + "-01T00:00:00Z").getUTCDay() + 6) % 7;
  const last = new Date(Date.UTC(Number(year), Number(month.slice(5)), 0)).getUTCDate();
  const habitFilter = "× Thói quen xấu";
  const entries = filter === habitFilter ? flagged : recorded.filter(d => filter === "Tất cả" || d.sports.some(s => s === filter));
  const runPercent = Math.round(100 * km / runGoal);
  const metrics = [
    { label: "Tổng buổi vận động", value: total, hint: "Buổi trong tháng", icon: Activity, tone: "text-teal-700 bg-teal-50" },
    { label: "Tổng km chạy bộ", value: number(km) + " km", hint: runPercent + "% · Mục tiêu " + number(runGoal) + " km", icon: Footprints, tone: "text-orange-600 bg-orange-50" },
    { label: "Ngày active", value: active.length + "/" + last, hint: "Ngày có vận động", icon: Zap, tone: "text-sky-700 bg-sky-50" },
    { label: "Môn tập nhiều nhất", value: total ? best.sport : "—", hint: best.count + " buổi", icon: Medal, tone: "text-violet-600 bg-violet-50" },
  ];
  let accumulated = 0;
  const stops = counts.filter(c => c.count).map(({ sport, count }) => {
    const start = accumulated;
    accumulated += count / total * 100;
    return colors[sport] + " " + start + "% " + accumulated + "%";
  });
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <button disabled={busy || month === "1000-01"} className={subtle} aria-label="Tháng trước" onClick={() => changeMonth(shiftMonth(month, -1))}><ChevronLeft size={17} /></button>
        <select className={subtle} disabled={busy} aria-label="Chọn tháng" value={month} onChange={e => changeMonth(e.target.value)}>
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={year + "-" + String(i + 1).padStart(2, "0")}>Tháng {i + 1}/{year}</option>)}
        </select>
        <button disabled={busy || month === "9999-12"} className={subtle} aria-label="Tháng sau" onClick={() => changeMonth(shiftMonth(month, 1))}><ChevronRight size={17} /></button>
      </div>
      <button className={subtle} onClick={() => open({ type: "targets" })}><Pencil size={13} />Mục tiêu</button>
    </div>
    <section className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
      {metrics.map(({ label, value, hint, icon: Icon, tone }, index) => <div key={label} className={panel + " space-y-2"}>
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600"><Icon size={27} className={"shrink-0 rounded-lg p-1.5 " + tone} />{label}</div>
        <div className="text-xl font-bold tabular-nums xl:text-2xl">{value}</div>
        <p className="text-[11px] text-slate-500">{hint}</p>
        {index === 1 && <Progress value={runPercent} color={colors["Chạy bộ"]} />}
      </div>)}
    </section>
    <section className="grid grid-cols-1 gap-3 md:grid-cols-[1.25fr_1fr]">
      <div className={panel}>
        <h2 className="font-bold">Lịch vận động tháng {Number(month.slice(5))}</h2>
        <div className="my-3 flex flex-wrap gap-x-3 gap-y-2 text-xs text-slate-600">
          {sports.map(s => <span className="flex items-center gap-1" key={s}><Dot sport={s} />{s}</span>)}
          <span className="font-semibold text-rose-600">× Xấu</span>
        </div>
        <div className="grid grid-cols-7 gap-1 xl:gap-1.5">
          {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(day => <span key={day} className="pb-1 text-center text-xs font-semibold text-slate-500 last:text-rose-500">{day}</span>)}
          {Array.from({ length: offset }, (_, i) => <span key={i} />)}
          {Array.from({ length: last }, (_, i) => {
            const date = month + "-" + String(i + 1).padStart(2, "0");
            const d = recorded.find(row => row.date === date);
            const marks = d?.habits.length ?? 0;
            const distance = d?.runTenths ? number(d.runTenths / 10) + "km" : "";
            return <button key={date} disabled={busy} onClick={() => open({ type: "activity", date })}
              aria-label={[formatDate(date), ...(d?.sports ?? []), distance, marks ? marks + " thói quen xấu" : ""].join(" ")}
              aria-current={today === date ? "date" : undefined}
              className={"relative flex min-h-[64px] min-w-0 flex-col rounded-lg border px-0.5 py-1 text-[11px] font-semibold hover:border-teal-400 aria-[current=date]:border-teal-600 aria-[current=date]:ring-1 aria-[current=date]:ring-teal-600 xl:min-h-[72px] xl:px-1.5 " +
                (d ? "border-teal-100 bg-teal-50/50" : "border-[#EFE8D8] bg-[#FFFDF7]")}>
              <span className="flex w-full justify-between"><span className="pl-0.5">{i + 1}</span>
              {!!marks && <b className="rounded bg-rose-100 px-0.5 text-[10px] leading-4 text-rose-700">×{marks > 1 ? marks : ""}</b>}
              </span>
              {distance && <span className="ml-auto whitespace-nowrap rounded bg-orange-100 px-0.5 text-[9px] leading-4 tracking-tight text-orange-800">{distance}</span>}
              <span className="mt-auto grid grid-cols-3 gap-0.5 self-center">
                {d?.sports.map(s => <span key={s} className="size-1.5 rounded-full xl:size-2" style={{ backgroundColor: colors[s] }} />)}
              </span>
            </button>;
          })}
        </div>
      </div>
      <div className={panel}>
        <h2 className="font-bold">Thống kê theo môn</h2>
        <div className="mx-auto my-5 grid size-40 place-items-center rounded-full lg:size-44"
          style={{ background: total ? "conic-gradient(" + stops.join(",") + ")" : "#F1F5F9" }}>
          <div className="flex h-[74%] w-[74%] flex-col items-center justify-center rounded-full bg-white">
            <b className="text-3xl tabular-nums">{total}</b><span className="text-xs text-slate-500">Tổng buổi</span>
          </div>
        </div>
        <ul className="divide-y divide-[#EFE8D8] text-xs">
          {counts.map(({ sport, count }) => <li key={sport} className="flex flex-wrap items-center gap-2 py-2.5">
            <Dot sport={sport} /><span className="font-medium">{sport}</span>
            {sport === "Chạy bộ" && <span className="rounded-full bg-orange-50 px-2 py-1 text-[11px] font-semibold text-orange-700">{number(km)} km</span>}
            <span className="ml-auto tabular-nums text-slate-500">{count} buổi</span>
            <b className="w-12 text-right tabular-nums">{total ? number(Math.round(count / total * 1000) / 10) : 0}%</b>
          </li>)}
        </ul>
        <div className="mt-3 rounded-xl border border-rose-100 bg-rose-50/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Thói quen xấu trong tháng</h3>
            <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-700">× {flagged.length} ngày</span>
          </div>
          {Array.from(new Set([...initialHabits, ...data.profile.customHabits, ...habitCounts.keys()])).map(name =>
            <div key={name} className="mt-2 flex justify-between gap-2 text-xs">
              <span className="min-w-0 break-words">{name}</span><b className="shrink-0 text-rose-700">{habitCounts.get(name) ?? 0} lần</b>
            </div>)}
        </div>
      </div>
    </section>
    <section className={panel + " space-y-3"}>
      <h2 className="font-bold">Nhật ký vận động tháng <span className="text-sm font-normal text-slate-500">({entries.length} ngày)</span></h2>
      <Filters options={[...sports, habitFilter]} value={filter} select={select} />
      <div className="max-h-[340px] divide-y divide-[#EFE8D8] overflow-y-auto [scrollbar-width:thin] md:max-h-none">
        {!entries.length && <p className="py-5 text-center text-sm text-slate-500">Chưa có buổi tập phù hợp. Chọn ngày trên lịch để ghi nhận.</p>}
        {entries.map(d => <div key={d.date} className="flex items-center gap-2 py-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <b className="mr-2 text-xs">{formatDate(d.date)}</b>
            {d.sports.map(s => <span key={s} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium" style={{ backgroundColor: colors[s] + "18" }}>
              <Dot sport={s} />{s}{s === "Chạy bộ" && " · " + number(d.runTenths / 10) + " km"}
            </span>)}
            {d.habits.map(h => <div key={h.name} className="min-w-0 basis-full break-words text-xs leading-5">
              <span className="rounded-md bg-rose-50 px-2 py-1 font-semibold text-rose-700">× {h.name}</span>
              {h.bedtime && <b className="ml-2 text-violet-700">Ngủ lúc {h.bedtime}</b>}
              {h.note && <p className="mt-1 text-slate-600">{h.note}</p>}
            </div>)}
          </div>
          <button className={subtle} disabled={busy} aria-label={"Sửa " + d.date} onClick={() => open({ type: "activity", date: d.date })}><Pencil size={14} /></button>
          <button className={subtle + " text-rose-600"} disabled={busy} aria-label={"Xóa " + d.date} onClick={() => save({ type: "activity", date: d.date }, true)}><Trash2 size={14} /></button>
        </div>)}
      </div>
    </section>
    <section className="grid gap-3 md:grid-cols-3">
      <div className={panel + " space-y-3"}>
        <h3 className="flex items-center gap-1.5 text-sm font-bold"><Droplets size={18} className="text-sky-500" />Nước uống hôm nay</h3>
        <div className="grid grid-cols-2 items-center gap-2">
          <b className="col-span-2 text-lg tabular-nums">{number(water)} L{waterGoal && " / " + number(waterGoal) + " L"}</b>
          <button className={subtle} aria-label="Giảm 0,25 lít" disabled={busy || !water} onClick={() => save({ type: "water", delta: -1 })}>− 0.25L</button>
          <button className={subtle} aria-label="Thêm 0,25 lít" disabled={busy} onClick={() => save({ type: "water", delta: 1 })}><Plus size={14} />0.25L</button>
        </div>
        <Progress color="#0EA5E9" value={waterGoal ? water / waterGoal * 100 : 0} />
        {!waterGoal && <button className="text-xs text-teal-700" onClick={() => open({ type: "targets" })}>Đặt mục tiêu nước uống</button>}
      </div>
      <div className={panel + " space-y-2"}>
        <h3 className="flex items-center gap-1.5 text-sm font-bold"><Moon size={18} className="text-violet-500" />Mục tiêu giấc ngủ</h3>
        <button className="text-left text-sm font-semibold text-teal-700" onClick={() => open({ type: "targets" })}>
          {bedtime ? bedtime + " – " + wakeTime + " · " + hours(sleepMinutes(bedtime, wakeTime)) : "Ngủ trước 22:00 · Dậy 04:30 – 05:00"}
        </button>
        <p className="text-xs text-slate-500">Trung bình tháng · {average ? hours(average) : "Chưa ghi nhận"}</p>
        <button className={subtle} onClick={() => open({ type: "sleep" })}>Ghi giấc ngủ</button>
      </div>
      <div className={panel + " space-y-2"}>
        <h3 className="flex items-center gap-1.5 text-sm font-bold"><Scale size={18} className="text-emerald-500" />Cân nặng gần nhất</h3>
        {data.latest ? <p className="text-sm"><b>{number(data.latest.weight)} kg</b> · {formatDate(data.latest.date)}</p> : <p className="text-xs text-slate-500">Chưa ghi nhận</p>}
        <button className={subtle} onClick={() => open({ type: "weight" })}>Cập nhật cân nặng</button>
      </div>
    </section>
  </>;
}
