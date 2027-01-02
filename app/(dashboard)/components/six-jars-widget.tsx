"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Pencil, X } from "lucide-react";
import { allocate, MAX_BUDGET, money, presets, resizePlan, share, sum } from "@/lib/expense-plan";

export type SixJarView = {
  id: string;
  label: string;
  limitAmount: number;
  categoryIds: string[];
  investmentAmount: number;
  syncHint?: string;
};

type Category = { id: string; label: string };
type Edit = Pick<SixJarView, "id" | "label" | "categoryIds">;
type Plan = { budget: number; jars: SixJarView[] };
const colors = ["#2563eb", "#7c3aed", "#059669", "#f59e0b", "#0891b2", "#e11d48"];
const field = "min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm tabular-nums focus:border-rose-500 focus:outline-none";
const action = "rounded-lg border bg-white px-3 py-2 text-xs font-semibold hover:border-rose-300 disabled:opacity-50";
const primary = "rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const digits = (text: string) => Number(text.replace(/\D/g, ""));
const formatted = (n: number) => n ? n.toLocaleString("vi-VN") : "";
const pct = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) + "%";

export function JarDonut({ budget, jars }: Plan) {
  const total = sum(jars.map(jar => jar.limitAmount));
  const base = Math.max(budget, total, 1);
  let angle = 0;
  const segments = jars.map((jar, i) => {
    const start = angle;
    angle += jar.limitAmount / base * 360;
    return colors[i] + " " + start + "deg " + angle + "deg";
  });
  return (
    <section className="min-w-0 rounded-2xl border bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Phân bổ ngân sách 6 lọ</h2>
      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:justify-around md:min-h-[220px]">
        <div className="grid aspect-square w-40 shrink-0 place-items-center rounded-full md:w-[38%] md:max-w-[196px]"
          style={{ background: `conic-gradient(${segments.join(",")}, #e2e8f0 ${angle}deg 360deg)` }}>
          <div className="grid aspect-square w-[72%] place-content-center rounded-full bg-white text-center">
            <strong className="text-xl tabular-nums">{budget ? pct(share(total, budget)) : "—"}</strong>
            <span className="text-xs text-slate-500">Đã phân bổ</span>
          </div>
        </div>
        <ul className="grid w-full min-w-0 gap-2.5 text-xs sm:w-auto sm:flex-1">
          {jars.map((jar, i) => <li key={jar.id} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colors[i] }} />
            <span className="flex-1 [overflow-wrap:anywhere]">{jar.label}</span>
            <b className="tabular-nums">{pct(share(jar.limitAmount, budget))}</b>
          </li>)}
        </ul>
      </div>
    </section>
  );
}

function PercentInput({ label, amount, budget, onChange }: {
  label: string; amount: number; budget: number; onChange: (amount: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return <span className="inline-flex items-center gap-1 text-sm">
    <input type="number" min="0" max="100" step="any" inputMode="decimal" aria-label={label}
      className={field + " w-[78px] text-right"} value={draft ?? share(amount, budget)}
      onBlur={() => setDraft(null)} onChange={event => {
        const text = event.target.value;
        const value = Math.min(100, Math.max(0, Number(text)));
        setDraft(value === Number(text) ? text : String(value));
        onChange(Math.round(budget * value / 100));
      }} />%
  </span>;
}

export function SixJarsWidget({ year, plan, categories, expenses, onChange, onSaving }: {
  year: string;
  plan: Plan;
  categories: Category[];
  expenses: { amount: number; category: string }[];
  onChange: (plan: Plan) => void;
  onSaving: (saving: boolean) => void;
}) {
  const { jars, budget } = plan;
  const initialPlan = useRef<Plan | null>(null);
  const [editing, setEditing] = useState<SixJarView | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const limits = jars.map(jar => jar.limitAmount);
  const total = sum(limits);
  const difference = budget - total;
  const owner = new Map(jars.flatMap(jar => jar.categoryIds.map(id => [id, jar] as const)));
  const unassigned = categories.filter(category => !owner.has(category.id));
  const spent = new Map<string, number>();
  for (const row of expenses) spent.set(row.category, (spent.get(row.category) ?? 0) + row.amount);

  function update(values: number[], nextBudget = budget) {
    setDirty(true);
    setError("");
    setMessage("");
    onChange({ budget: nextBudget, jars: jars.map((jar, i) => ({ ...jar, limitAmount: values[i] })) });
  }

  function changeBudget(next: number) {
    if (next > MAX_BUDGET) {
      setError("Ngân sách tối đa " + money(MAX_BUDGET));
      return;
    }
    // Keep the original ratios while the input passes through small intermediate values.
    const base = initialPlan.current ?? plan;
    update(base.budget ? resizePlan(base.jars.map(jar => jar.limitAmount), base.budget, next)
      : allocate(next, presets[0].weights), next);
  }

  async function save(draft?: SixJarView) {
    if (busy || !budget) return;
    const next = draft ? jars.map(jar => jar.id === draft.id ? draft : {
      ...jar, categoryIds: jar.categoryIds.filter(id => !draft.categoryIds.includes(id)),
    }) : jars;
    const edit: Edit | undefined = draft && { id: draft.id, label: draft.label.trim(), categoryIds: draft.categoryIds };
    setBusy(true);
    onSaving(true);
    setError("");
    try {
      const result = await fetch("/api/jars", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, budget, limits: next.map(jar => jar.limitAmount), edit }),
      });
      if (!result.ok) {
        const data = await result.json().catch(() => null);
        setError(result.status === 401 ? "Vui lòng đăng nhập lại." : data?.error || "Không lưu được phân bổ. Vui lòng thử lại.");
        return;
      }
      onChange({ budget, jars: next });
      setEditing(null);
      setDirty(false);
      setMessage("Đã lưu phân bổ năm " + year);
    } catch {
      setError("Không kết nối được máy chủ. Vui lòng thử lại.");
    } finally {
      setBusy(false);
      onSaving(false);
    }
  }

  return (
    <section className="min-w-0 rounded-2xl border bg-white p-3 shadow-sm md:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">6 chiếc lọ tài chính</h2>
        <button type="button" className={primary} onClick={() => save()} disabled={!budget || busy}>
          {busy ? "Đang lưu…" : "Lưu phân bổ"}
        </button>
      </div>
      <fieldset disabled={busy} className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
          <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">Ngân sách năm
            <input inputMode="numeric" className={field + " w-40"} value={formatted(budget)} placeholder="Nhập số tiền"
              onFocus={() => { initialPlan.current = plan; }} onBlur={() => { initialPlan.current = null; }}
              onChange={e => changeBudget(digits(e.target.value))} />
          </label>
          <span className="text-xs text-slate-600">≈ {money(budget / 12)}/tháng</span>
          <div className="flex flex-wrap gap-1.5 md:ml-auto">
            {[600, 800, 1000, 1200].map((n, i) => <button type="button" key={n} aria-pressed={budget === n * 1e6}
              className={action + " aria-pressed:border-rose-300 aria-pressed:bg-rose-50 aria-pressed:text-rose-800"}
              onClick={() => changeBudget(n * 1e6)}>{["600tr", "800tr", "1 tỷ", "1,2 tỷ"][i]}</button>)}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <b>Phân bổ nhanh</b>
          {presets.map(preset => <button key={preset.label} type="button" className={action}
            onClick={() => update(allocate(budget, preset.weights))}>
            {preset.weights.join("/")} · {preset.label}
          </button>)}
        </div>
        <div role="status" className={"flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold " +
          (!budget || difference < 0 ? "bg-rose-50 text-rose-800" : difference ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800")}>
          {!budget ? "Nhập ngân sách năm lớn hơn 0." : !difference ? "Đã phân bổ đủ 100% · " + money(total) :
            `Tổng ${pct(share(total, budget))} · ${difference > 0 ? "Thiếu" : "Thừa"} ${pct(share(Math.abs(difference), budget))} · ${money(Math.abs(difference))}`}
          {!!difference && <button type="button" className={action} onClick={() => update(allocate(budget, limits))}>Cân bằng về 100%</button>}
          {dirty ? <span>Chưa lưu</span> : message}
        </div>
        {error && !editing && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {jars.map((jar, i) => {
            const limit = jar.limitAmount;
            const actual = jar.categoryIds.reduce((value, id) => value + (spent.get(id) ?? 0), jar.investmentAmount);
            const used = share(actual, limit);
            const change = (amount: number) => update(limits.map((n, index) => index === i ? amount : n));
            return <article key={jar.id} className="min-w-0 rounded-xl border p-3 text-xs" style={{ borderTop: "3px solid " + colors[i] }}>
              <div className="flex items-start justify-between gap-1">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold [overflow-wrap:anywhere]">{jar.label}</h3>
                  <p className="mt-1 truncate text-slate-500">{[jar.syncHint, ...categories.filter(c => jar.categoryIds.includes(c.id)).map(c => c.label)].filter(Boolean).join(" · ") || "Chưa gán danh mục"}</p>
                </div>
                <button type="button" aria-label={"Sửa lọ " + jar.label} disabled={!budget} onClick={() => { setError(""); setEditing(jar); }}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Pencil size={16} /></button>
              </div>
              <div className="my-2 flex items-center gap-3">
                <input aria-label={"Tỷ lệ " + jar.label} type="range" min="0" max="100" step="0.01" className="h-8 min-w-0 flex-1"
                  style={{ accentColor: colors[i] }} value={share(limit, budget)} onChange={e => change(Math.round(budget * Number(e.target.value) / 100))} />
                <PercentInput label={"Mục tiêu " + jar.label} budget={budget} amount={limit} onChange={change} />
              </div>
              <dl className="space-y-1.5 tabular-nums [&>div]:flex [&>div]:justify-between [&_dd]:font-semibold [&_dt]:text-slate-500">
                <div><dt>Hạn mức năm</dt><dd>{money(limit)}</dd></div>
                <div><dt>Hạn mức tháng</dt><dd>{money(limit / 12)}</dd></div>
                <div><dt>Thực tế</dt><dd>{money(actual)}</dd></div>
              </dl>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ backgroundColor: actual > limit ? "#e11d48" : colors[i], width: (actual > limit ? 100 : used) + "%" }} />
              </div>
              <p className={"mt-1.5 " + (actual > limit ? "text-rose-700" : "text-slate-600")}>
                {limit ? "Đã dùng " + pct(used) : "Chưa đặt hạn mức"}{actual > limit && " · Vượt " + money(actual - limit)}
              </p>
            </article>;
          })}
        </div>
        <p className="text-xs text-slate-600">{unassigned.length ?
          `${unassigned.length} danh mục chưa gán lọ — mở Sửa lọ để chọn (${unassigned.map(c => c.label).join(", ")}).` :
          "Tất cả danh mục chi tiêu đã được gán lọ."}</p>
      </fieldset>
      {editing && <JarEditor {...{ budget, categories, owner, busy, error }} jar={editing} onClose={() => setEditing(null)} onSave={save} />}
    </section>
  );
}

function JarEditor({ jar, budget, categories, owner, busy, error, onClose, onSave }: {
  jar: SixJarView; budget: number; categories: Category[]; owner: Map<string, SixJarView>;
  busy: boolean; error: string; onClose: () => void; onSave: (jar: SixJarView) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [label, setLabel] = useState(jar.label);
  const [amount, setAmount] = useState(jar.limitAmount);
  const [ids, setIds] = useState(jar.categoryIds);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy && amount <= budget && label.trim()) onSave({ ...jar, label: label.trim(), limitAmount: amount, categoryIds: ids });
  }

  return (
    <dialog ref={dialog} aria-labelledby="jar-title" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}
      className="m-auto max-h-[85vh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-3 text-sm text-slate-900 shadow-xl backdrop:bg-slate-950/40 md:p-5">
      <form onSubmit={submit}>
        <fieldset className="min-w-0 space-y-3" disabled={busy}>
          <div className="flex items-center justify-between">
            <h2 id="jar-title" className="font-bold [overflow-wrap:anywhere]">Sửa lọ {jar.label}</h2>
            <button aria-label="Đóng" type="button" onClick={onClose} className="p-2"><X size={18} /></button>
          </div>
          <label className="grid gap-1">Tên lọ<input required maxLength={40} className={field} value={label} onChange={e => setLabel(e.target.value)} /></label>
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <div className="grid gap-1">Mục tiêu (%)<PercentInput label="Mục tiêu (%)" amount={amount} budget={budget} onChange={setAmount} /></div>
            <label className="grid min-w-0 gap-1">Hạn mức năm
              <input inputMode="numeric" className={field} value={amount.toLocaleString("vi-VN")} onChange={e => setAmount(digits(e.target.value))} />
            </label>
          </div>
          <p className="text-xs text-slate-600">{amount > budget ? "Hạn mức không được vượt ngân sách năm." :
            `Gợi ý ${pct(share(amount, budget))} ngân sách năm · hiện ${money(amount)}`}</p>
          <h3 className="font-semibold">Danh mục trong lọ</h3>
          {jar.syncHint && <p className="text-xs text-slate-500">Thực tế gồm {jar.syncHint} và chi tiêu của các danh mục đã chọn.</p>}
          <div className="max-h-56 divide-y overflow-y-auto rounded-lg border [scrollbar-width:thin]">
            {categories.map(category => {
              const current = owner.get(category.id);
              return <label key={category.id} className="flex cursor-pointer items-center gap-3 p-2 hover:bg-slate-50">
                <input type="checkbox" checked={ids.includes(category.id)} onChange={e => setIds(e.target.checked ?
                  [...ids, category.id] : ids.filter(id => id !== category.id))} />
                <span>{category.label}
                  {current?.id !== jar.id && <small className="block text-slate-500">{current ? "Đang ở lọ " + current.label : "Chưa gán lọ"}</small>}
                </span>
              </label>;
            })}
          </div>
          <p className="text-xs text-slate-500">Tên lọ và danh mục áp dụng cho mọi năm. Lưu lọ cũng lưu phân bổ đang chỉnh.</p>
          {error && <p role="alert" className="text-rose-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={action} onClick={onClose}>Hủy</button>
            <button type="submit" className={primary} disabled={!label.trim() || amount > budget}>{busy ? "Đang lưu…" : "Lưu lọ"}</button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
