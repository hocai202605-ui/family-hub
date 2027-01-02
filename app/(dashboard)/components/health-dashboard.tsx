"use client";

import { useEffect, useState } from "react";
import { HeartPulse, Pencil, Pill, Plus, Stethoscope, Syringe, Trash2 } from "lucide-react";
import { kinds, people, type HealthData, type Person } from "@/lib/health";
import { vietnamToday } from "@/lib/vietnam-date";
import { HealthActivity } from "./health-activity";
import { HealthDayEditor } from "./health-day-editor";
import { HealthEditor } from "./health-editor";
import { chip, Filters, formatDate, loadHealth, panel, primary, strip, subtle, type Editor, type PanelProps } from "./health-ui";

export function HealthDashboard() {
  const [member, setMember] = useState<Person>("CK");
  const [medical, setMedical] = useState(false);
  const [recordFilter, setRecordFilter] = useState("Tất cả");
  const [activityFilter, setActivityFilter] = useState("Tất cả");
  const [today, setToday] = useState(() => vietnamToday());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [data, setData] = useState<HealthData>();
  const [version, refresh] = useState(0);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<Editor>();
  function open(next: Editor) {
    if (busy) return;
    setError("");
    setEditor(next);
  }
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const timer = setInterval(() => setToday(vietnamToday()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    loadHealth(member, month, ctrl.signal).then(payload => {
      if (!ctrl.signal.aborted) { setData(payload); setBusy(false); }
    }).catch(e => {
      if (!ctrl.signal.aborted) { setError(e.message || "Không tải được dữ liệu."); setBusy(false); }
    });
    return () => ctrl.abort();
  }, [member, month, version, today]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  function clear() {
    setError("");
    setData(undefined);
    setRecordFilter("Tất cả");
    setActivityFilter("Tất cả");
    setToast("");
  }
  async function save(body: Record<string, unknown>, remove = false) {
    if (busy) return;
    if (remove && !window.confirm(body.type === "medical" ? "Xóa hồ sơ này?" : "Xóa vận động và thói quen xấu của ngày này?")) return;
    setBusy(true);
    setToast("");
    setError("");
    try {
      const response = await fetch("/api/health", {
        method: remove ? "DELETE" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, member }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      const nextMonth = body.type !== "medical" && typeof body.date === "string" ? body.date.slice(0, 7) : month;
      if (nextMonth !== month) setData(undefined);
      setMonth(nextMonth);
      if (body.type === "medical") {
        setMedical(true);
        if (!remove && recordFilter !== "Tất cả" && body.kind !== recordFilter) {
          setRecordFilter("Tất cả");
        }
      }
      if (body.type === "activity" && !remove) {
        const matches = activityFilter === "× Thói quen xấu"
          ? Array.isArray(body.habits) && body.habits.length > 0
          : Array.isArray(body.sports) && body.sports.includes(activityFilter);
        if (!matches) setActivityFilter("Tất cả");
      }
      setEditor(undefined);
      refresh(v => v + 1);
      setToast(remove ? "Đã xóa ghi nhận" : "Đã lưu · " + people[member]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được. Vui lòng thử lại.");
      setBusy(false);
    }
  }

  return <div className="min-h-screen min-w-0 bg-[#FFFDF7] p-3 text-slate-900 md:p-5">
    <div className="mx-auto max-w-[1440px] space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold md:text-2xl"><HeartPulse className="text-rose-500" />Sức khỏe gia đình</h1>
          <p className="mt-1 text-xs text-slate-500 md:text-sm">Theo dõi vận động, sinh hoạt và lịch chăm sóc từng người.</p>
        </div>
        <button className={primary} disabled={!data || busy} onClick={() => open({ type: "medical", kind: kinds.find(k => k === recordFilter) })}><Plus size={16} />Ghi nhận mới</button>
      </header>
      <div className={strip} role="group" aria-label="Thành viên">
        {(Object.keys(people) as Person[]).map(key => <button key={key} className={chip} disabled={busy} aria-pressed={key === member}
          onClick={() => { if (member !== key) { clear(); setMember(key); } }}>{people[key]}</button>)}
      </div>
      <div className="grid grid-cols-2 border-b border-[#EFE8D8] md:flex md:gap-5">
        {["Vận động & Sinh hoạt", "Hồ sơ y tế & Tiêm chủng"].map((label, i) =>
          <button key={label} className="border-b-2 border-transparent px-1 pb-3 text-xs font-bold text-slate-500 aria-pressed:border-teal-700 aria-pressed:text-teal-800 md:text-sm"
            aria-pressed={medical === !!i} onClick={() => setMedical(!!i)}>{label}</button>)}
      </div>
      {error && !editor && <p className={panel + " text-sm text-rose-700"} role="alert">{error} <button className={subtle} onClick={() => { clear(); refresh(v => v + 1); }}>Tải lại</button></p>}
      {!data && !error && <p className={panel} role="status">Đang tải dữ liệu…</p>}
      {data && (medical
        ? <MedicalPanel filter={recordFilter} select={setRecordFilter} key={member} data={data} open={open} save={save} busy={busy} />
        : <HealthActivity filter={activityFilter} select={setActivityFilter} key={member} data={data} open={open} save={save} busy={busy} today={today} month={month}
            changeMonth={m => { if (m !== month) { clear(); setMonth(m); } }} />)}
      {editor?.type === "activity" && data && <HealthDayEditor date={editor.date} member={member} data={data} save={save} busy={busy} error={error}
        close={() => { setError(""); setEditor(undefined); }} />}
      {editor && editor.type !== "activity" && data && <HealthEditor editor={editor} member={member} today={today} data={data} month={month}
        close={() => { setError(""); setEditor(undefined); }} save={save} busy={busy} error={error} />}
      {toast && <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-xl bg-teal-900 px-4 py-3 text-sm text-white shadow-lg" role="status">{toast}</div>}
    </div>
  </div>;
}

function MedicalPanel({ data: { profile, records }, open, save, busy, filter, select }: PanelProps) {
  const rows = records.filter(r => filter === "Tất cả" || r.kind === filter);
  return <>
    <section className={panel}>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Tổng quan y tế</h2>
        <button className={subtle} onClick={() => open({ type: "profile" })}><Pencil size={14} />Cập nhật</button>
      </header>
      <dl className="grid gap-2 md:grid-cols-3">
        {[["Nhóm máu", profile.blood], ["Dị ứng", profile.allergies], ["Lưu ý theo dõi", profile.notes]].map(([name, text]) =>
          <div key={name} className="min-w-0 rounded-xl bg-[#FFF9EC] p-3 text-sm">
            <dt className="mb-1 text-xs text-slate-500">{name}</dt>
            <dd className="whitespace-pre-wrap break-words font-semibold">{text || "Chưa cập nhật"}</dd>
          </div>)}
      </dl>
    </section>
    <section className={panel + " space-y-3"}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Hồ sơ y tế <span className="text-sm font-medium text-slate-500">({rows.length})</span></h2>
        <button className={primary} onClick={() => open({ type: "medical", kind: kinds.find(k => k === filter) })}><Plus size={15} />Thêm lịch khám / tiêm</button>
      </header>
      <Filters options={kinds} value={filter} select={select} />
      <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
        {!rows.length && <p className="py-6 text-center text-sm text-slate-500">Chưa có hồ sơ phù hợp.</p>}
        {rows.map(r => {
          const Icon = r.kind === "Tiêm chủng" ? Syringe : r.kind === "Đơn thuốc" ? Pill : Stethoscope;
          const tone = r.status === "Đã hoàn thành" ? "bg-emerald-50 text-emerald-800" : r.status === "Định kỳ" ? "bg-violet-50 text-violet-700" : "bg-amber-50 text-amber-800";
          return <article key={r.id} className="flex items-start gap-2 rounded-xl border border-[#EFE8D8] p-3">
            <Icon className="shrink-0 rounded-xl bg-teal-50 p-2 text-teal-700" size={36} />
            <div className="min-w-0 flex-1 space-y-1 break-words">
              <h3 className="text-sm font-bold">{r.title}</h3>
              <p className="text-xs text-slate-600">{formatDate(r.date)} · {r.kind}</p>
              <span className={"inline-block rounded-full px-2 py-1 text-[11px] font-semibold " + tone}>{r.status}</span>
              {r.details && <p className="whitespace-pre-wrap text-sm text-slate-600">{r.details}</p>}
            </div>
            <div className="flex shrink-0 flex-col md:flex-row">
              <button disabled={busy} className="p-2" aria-label={"Sửa " + r.title} onClick={() => open({ type: "medical", record: r })}><Pencil size={15} /></button>
              <button disabled={busy} className="p-2 text-rose-600" aria-label={"Xóa " + r.title} onClick={() => save({ type: "medical", id: r.id }, true)}><Trash2 size={15} /></button>
            </div>
          </article>;
        })}
      </div>
    </section>
  </>;
}
