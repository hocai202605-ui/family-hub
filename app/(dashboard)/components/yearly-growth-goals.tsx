"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { categories, goalStats, quarterEnd, type GrowthGoal } from "@/lib/growth-goals";
import { vietnamToday } from "@/lib/vietnam-date";

const tones: Record<GrowthGoal["category"], string> = {
  "Sự nghiệp": "bg-indigo-50 text-indigo-700",
  "Sức khỏe": "bg-emerald-50 text-emerald-700",
  "Tài chính": "bg-amber-50 text-amber-800",
  "Gia đình": "bg-rose-50 text-rose-700",
  "Học tập": "bg-sky-50 text-sky-700",
  "Khác": "bg-slate-100 text-slate-600",
};
const owners = { CK: "CK", VK: "VK", GIA_DINH: "Gia đình" };
const quarters = [1, 2, 3, 4];
const field = "mt-1 block w-full min-w-0 rounded-lg border border-slate-200 p-2 text-sm font-normal";
const action = "inline-flex items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50";

function GoalEditor({ initial, close, save, busy, error }: {
  initial: GrowthGoal; close: () => void; save: (goal: GrowthGoal) => void; busy: boolean; error: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(initial);
  const { year, quarter, progress } = draft;
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function update(changes: Partial<GrowthGoal>) {
    setDraft(prev => ({ ...prev, ...changes }));
  }
  function changePeriod(q: number | null) {
    update({ quarter: q, deadline: quarterEnd(year, q), progress: q && progress < 100 ? 0 : progress });
  }
  return <dialog ref={ref} aria-labelledby="goal-heading" onCancel={e => busy ? e.preventDefault() : close()}
    className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg rounded-2xl p-0 text-slate-800 shadow-xl backdrop:bg-slate-950/40">
    <form onSubmit={e => { e.preventDefault(); if (draft.title.trim()) save(draft); }} className="space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <h2 id="goal-heading" className="font-bold">{draft.id ? "Sửa" : "Thêm"} mục tiêu · {year}</h2>
        <button type="button" aria-label="Đóng" disabled={busy} onClick={close}><X size={18} /></button>
      </div>
      <fieldset disabled={busy} className="grid min-w-0 grid-cols-2 gap-3 text-xs font-semibold">
        <label className="col-span-2">Tiêu đề
          <input required maxLength={180} className={field} value={draft.title} onChange={e => update({ title: e.target.value })} />
        </label>
        <label className={quarter ? "" : "col-span-2"}>Loại
          <select className={field} value={quarter ? "quarter" : "year"} onChange={e => changePeriod(e.target.value === "year" ? null : 1)}>
            <option value="year">Mục tiêu Năm</option><option value="quarter">Mục tiêu Quý</option>
          </select>
        </label>
        {quarter && <label>Chọn quý<select className={field} value={quarter} onChange={e => changePeriod(Number(e.target.value))}>
          {quarters.map(q => <option key={q} value={q}>Quý {q}</option>)}
        </select></label>}
        <label>Danh mục<select className={field + " " + tones[draft.category]} value={draft.category}
          onChange={e => update({ category: e.target.value as GrowthGoal["category"] })}>
          {categories.map(c => <option key={c} className={tones[c]}>{c}</option>)}
        </select></label>
        <label>Người thực hiện<select className={field} value={draft.member} onChange={e => update({ member: e.target.value as GrowthGoal["member"] })}>
          {Object.entries(owners).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>
        <label className="col-span-2">Hạn hoàn thành
          <input required type="date" className={field} min={year + "-" + String((quarter ?? 1) * 3 - 2).padStart(2,"0") + "-01"}
            max={quarterEnd(year, quarter)} value={draft.deadline} onChange={e => update({ deadline: e.target.value })} />
        </label>
        {quarter ? <label className="col-span-2 flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-teal-600" checked={progress === 100} onChange={e => update({ progress: e.target.checked ? 100 : 0 })} />Đã hoàn thành
        </label> : <label className="col-span-2">Tiến độ · {progress}%
          <input className="mt-2 block w-full accent-teal-600" type="range" min={0} max={100} value={progress} onChange={e => update({ progress: Number(e.target.value) })} />
        </label>}
        <label className="col-span-2">Ghi chú<textarea className={field} maxLength={2000} value={draft.note} onChange={e => update({ note: e.target.value })} /></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" className="px-2 text-sm" disabled={busy} onClick={close}>Hủy</button>
        <button disabled={busy || !draft.title.trim()} className={action}>{busy ? "Đang lưu…" : "Lưu mục tiêu"}</button>
      </div>
    </form>
  </dialog>;
}

function AnnualProgress({ goal, busy, save }: { goal: GrowthGoal; busy: boolean; save: (goal: GrowthGoal) => void }) {
  const [preview, setPreview] = useState<number>();
  const value = preview ?? goal.progress;
  function commit() {
    if (!busy && value !== goal.progress) save({ ...goal, progress: value });
    setPreview(undefined);
  }
  return <div className="flex items-center gap-2">
    <input type="range" className="min-w-0 flex-1 accent-teal-600" disabled={busy} aria-label={"Tiến độ " + goal.title}
      min={0} max={100} value={value} onChange={e => setPreview(Number(e.target.value))}
      onPointerUp={commit} onKeyUp={commit} onBlur={commit} onPointerCancel={() => setPreview(undefined)} />
    <span className="text-xs font-bold tabular-nums text-teal-700">{value}%</span>
  </div>;
}

export function YearlyGrowthGoals({ goals, setGoals, year, member }: {
  goals: GrowthGoal[]; setGoals: (next: GrowthGoal[]) => void; year: string; member: "CK" | "VK";
}) {
  const [tab, setTab] = useState(0);
  const [editing, setEditing] = useState<GrowthGoal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const today = vietnamToday();
  const annual = goals.filter(g => !g.quarter);
  function edit(goal: GrowthGoal | null) {
    setError("");
    setNotice("");
    setEditing(goal);
  }
  function create(quarter: number | null) {
    edit({ id: "", year, member, quarter, deadline: quarterEnd(year, quarter), title: "", note: "", progress: 0, category: categories[0] });
  }
  async function save(goal: GrowthGoal, remove = false) {
    if (busy || (remove && !window.confirm("Xóa mục tiêu “" + goal.title + "”?"))) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/growth/yearly/goals", {
        method: remove ? "DELETE" : goal.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(remove ? { id: goal.id } : goal),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Không cập nhật được mục tiêu.");
        return;
      }
      const hidden = goal.member !== member && goal.member !== "GIA_DINH";
      if (remove || hidden) setGoals(goals.filter(g => g.id !== goal.id));
      else setGoals(goal.id ? goals.map(g => g.id === goal.id ? result : g) : [...goals, result]);
      if (!remove && hidden) setNotice("Đã lưu mục tiêu cho " + goal.member + ". Chuyển thành viên để xem.");
      if (!remove && tab) setTab(goal.quarter ? 2 : 1);
      setEditing(null);
    } catch {
      setError("Không thể cập nhật mục tiêu. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  function actions(goal: GrowthGoal) {
    return <div className="flex shrink-0 text-slate-500">
      <button className="p-2 hover:text-teal-700" aria-label={"Sửa " + goal.title} disabled={busy} onClick={() => edit(goal)}><Pencil size={14} /></button>
      <button className="p-2 hover:text-rose-700" aria-label={"Xóa " + goal.title} disabled={busy} onClick={() => save(goal, true)}><Trash2 size={14} /></button>
    </div>;
  }
  return <section className="space-y-3 rounded-xl border bg-white p-3 md:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">Mục tiêu Năm & Quý</h2>
      <div className="order-last flex w-full rounded-lg bg-slate-100 p-1 md:order-none md:w-auto">
        {["Tất cả", "Mục tiêu Năm", "Quý (Q1–Q4)"].map((label, i) =>
          <button key={label} aria-pressed={tab === i} onClick={() => setTab(i)}
            className="flex-auto rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 aria-pressed:bg-white aria-pressed:text-teal-800 aria-pressed:shadow-sm">{label}</button>)}
      </div>
      <button className={action} disabled={busy} onClick={() => create(tab === 2 ? 1 : null)}><Plus size={15} />Thêm mục tiêu</button>
    </div>
    {!editing && error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="text-sm text-teal-700">{notice}</p>}
    {tab !== 2 && <>
      <h3 className="text-sm font-semibold text-slate-600">Mục tiêu Năm · {year}</h3>
      {!annual.length && <p className="rounded-lg border border-dashed p-3 text-center text-sm text-slate-500">Chưa có mục tiêu năm.</p>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {annual.map(g => <article key={g.id} className="flex min-w-0 flex-col gap-2 rounded-xl border p-3">
          <div className="flex flex-wrap items-center gap-1 text-xs font-medium">
            <span className={"rounded-md px-2 py-1 " + tones[g.category]}>{g.category}</span>
            <span className="mr-auto rounded-md bg-slate-100 px-2 py-1">{owners[g.member]}</span>{actions(g)}
          </div>
          <h4 className="flex-1 break-words text-sm font-bold">{g.title}</h4>
          <AnnualProgress goal={g} busy={busy} save={save} />
          <p className="text-xs text-slate-500">Hạn {g.deadline.split("-").reverse().join("/")}</p>
        </article>)}
      </div>
    </>}
    {tab !== 1 && <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
      {quarters.map(q => {
        const items = goals.filter(g => g.quarter === q);
        const stats = goalStats(items);
        const current = today.startsWith(year + "-") && Math.ceil(Number(today.slice(5, 7)) / 3) === q;
        return <article key={q} className={"flex min-w-0 flex-col gap-2 rounded-xl border p-3 " + (current ? "border-teal-500 bg-teal-50/40 ring-1 ring-teal-500" : "")}>
          <h3 className="text-sm font-bold">Quý {q} <span className="font-normal text-slate-500">· T{q * 3 - 2}–T{q * 3}</span></h3>
          <span className="self-start rounded-full bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800">{stats.done}/{stats.total} hoàn thành · {stats.progress}%</span>
          <div className="h-1 rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-500" style={{ width: stats.progress + "%" }} /></div>
          <ul className="flex-1 divide-y">
            {items.map(g => <li key={g.id} className="flex flex-wrap items-center justify-between gap-1 py-1">
              <label className="flex min-w-[5rem] flex-1 cursor-pointer items-start gap-2 text-xs">
                <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-teal-600" checked={g.progress === 100} disabled={busy}
                  onChange={e => save({ ...g, progress: e.target.checked ? 100 : 0 })} />
                <span className="min-w-0 break-words"><span className={g.progress === 100 ? "text-slate-500 line-through" : ""}>{g.title}</span>
                  <span className="block text-[10px] text-slate-500">{owners[g.member]}</span>
                </span>
              </label>{actions(g)}
            </li>)}
          </ul>
          <button className="flex items-center justify-center gap-1 rounded-lg border border-dashed border-teal-200 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50"
            disabled={busy} onClick={() => create(q)}><Plus size={14} />Thêm mục tiêu Q{q}</button>
        </article>;
      })}
    </div>}
    {editing && <GoalEditor initial={editing} close={() => edit(null)} save={save} busy={busy} error={error} />}
  </section>;
}
