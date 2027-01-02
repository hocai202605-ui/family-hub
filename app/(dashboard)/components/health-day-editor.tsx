import { useEffect, useRef, useState } from "react";
import { Check, Plus, TriangleAlert, X } from "lucide-react";
import { habitKey, initialHabits, lateSleep, sports, type HealthData, type Person, type Sport } from "@/lib/health";
import { Dot, formatDate, primary, subtle, type Save } from "./health-ui";

const input = "mt-1 block w-full min-w-0 rounded-lg border bg-white px-2.5 py-2 text-sm font-normal";
const names = { CK: "Quỳnh", VK: "Vợ", BONG: "Bông", BA: "Bà" };
type Props = {
  date: string; member: Person; data: HealthData; close: () => void; save: Save; busy: boolean; error: string;
};

export function HealthDayEditor({ date, member, data, close, save, busy, error }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const day = data.days.find(d => d.date === date);
  const [selected, setSelected] = useState<Sport[]>(day?.sports ?? []);
  const [distance, setDistance] = useState(day?.runTenths ? String(day.runTenths / 10) : "");
  const [expanded, expand] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [warning, warn] = useState("");
  const [options, setOptions] = useState(() => {
    const all = new Set([...initialHabits, ...data.profile.customHabits, ...(day?.habits.map(h => h.name) ?? [])]);
    return Array.from(all, label => {
      const saved = day?.habits.find(h => h.name === label);
      return { name: label, note: saved?.note ?? "", bedtime: saved?.bedtime ?? "", checked: !!saved };
    });
  });
  const habits = options.filter(h => h.checked).map(({ name, note, bedtime }) => ({ name, note, bedtime }));
  const running = selected.includes("Chạy bộ");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function update(label: string, patch: Partial<typeof options[number]>) {
    setOptions(prev => prev.map(h => h.name === label ? { ...h, ...patch } : h));
  }
  function add() {
    const label = name.trim().normalize("NFC").replace(/\s+/g, " ");
    if (!label) return warn("Nhập tên thói quen.");
    if (options.some(h => habitKey(h.name) === habitKey(label))) return warn("Thói quen này đã có trong danh sách.");
    const entry = { name: label, note: "", bedtime: "" };
    setOptions(prev => [...prev, { ...entry, checked: true }]);
    setAdding(false);
    setName("");
    warn("");
    return entry;
  }
  return <dialog ref={dialog} onCancel={e => busy ? e.preventDefault() : close()} aria-labelledby="day-title"
    className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/40">
    <form onSubmit={e => {
      e.preventDefault();
      if (busy) return;
      const pending = adding && name.trim() ? add() : undefined;
      if (adding && name.trim() && !pending) {
        expand(true);
        return;
      }
      save({
        type: "activity", date, sports: selected,
        runTenths: running ? Math.round(Number(distance) * 10) : 0,
        habits: pending ? [...habits, pending] : habits,
      });
    }}>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-1 border-b border-[#EFE8D8] bg-[#FFF9EC] px-3 py-4">
        <div>
          <h2 id="day-title" className="text-sm font-bold md:text-base">Ghi nhận ngày {formatDate(date)}</h2>
          <p className="mt-1 text-xs text-slate-600">Thành viên: {names[member]} · Tích môn tập</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" title="Thói quen xấu / Lưu ý sinh hoạt" aria-label="Thói quen xấu / Lưu ý sinh hoạt" aria-expanded={expanded}
            aria-controls="habit-options" className={subtle + " relative text-rose-600 aria-expanded:border-rose-300 aria-expanded:bg-rose-50"}
            onClick={() => expand(!expanded)}>
            <TriangleAlert size={17} />
            {!!habits.length && <span className="absolute -right-1.5 -top-2 rounded-full bg-rose-600 px-1 text-[10px] text-white">{habits.length}</span>}
          </button>
          <button type="button" aria-label="Đóng" className={subtle} disabled={busy} onClick={close}><X size={17} /></button>
        </div>
      </header>
      <fieldset disabled={busy} className="min-w-0 space-y-3 p-3">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {sports.map(s => <label key={s} className={"flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-xs font-semibold " +
            (selected.includes(s) ? "border-teal-600 bg-teal-50" : "border-[#EFE8D8]")}>
            <input type="checkbox" name="sports" value={s} className="peer sr-only" checked={selected.includes(s)}
              onChange={e => setSelected(e.target.checked ? [...selected, s] : selected.filter(item => item !== s))} />
            <Dot sport={s} /><span className="peer-focus-visible:underline">{s}</span>
            <Check className="invisible ml-auto text-teal-700 peer-checked:visible" size={15} />
          </label>)}
        </div>
        {running && <div className="rounded-xl bg-orange-50 p-3">
          <label className="text-xs font-semibold">Số km đã chạy<input type="number" required name="distance" className={input} min="0.1" max="999.9" step="0.1" inputMode="decimal" value={distance} onChange={e => setDistance(e.target.value)} /></label>
          <div className="mt-2 flex flex-wrap gap-1">{[1, 2, 3, 5, 10].map(km => <button type="button" className={subtle} key={km} onClick={() => setDistance(String(km))}>{km}km</button>)}</div>
        </div>}
        <section id="habit-options" hidden={!expanded} className="space-y-2 rounded-xl border border-rose-100 bg-rose-50/50 p-2.5 text-xs">
          <div className="flex items-center justify-between gap-1">
            <h3 className="font-bold text-rose-800">Thói quen xấu / Lưu ý sinh hoạt (×)</h3>
            <button type="button" className={subtle} onClick={() => { setAdding(!adding); setName(""); warn(""); }}><Plus size={14} />{adding ? "Hủy" : "Thêm"}</button>
          </div>
          {adding && <div className="flex items-center gap-1">
            <input className={input} aria-label="Tên thói quen" placeholder="Tên thói quen" value={name} maxLength={60} onChange={e => setName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
            <button type="button" className={subtle} onClick={() => add()}>Thêm mục</button>
          </div>}
          {warning && <p role="alert" className="text-rose-700">{warning}</p>}
          {options.map(h => <div key={h.name} className="rounded-lg bg-white p-2.5">
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" className="size-4 shrink-0 accent-rose-600" checked={h.checked} onChange={e => update(h.name, { checked: e.target.checked })} />
              <span className="min-w-0 break-words">{h.name}</span>
            </label>
            {h.checked && <>
              <input className={input} aria-label={"Ghi chú " + h.name} placeholder="Ghi chú riêng…" maxLength={500}
                value={h.note} onChange={e => update(h.name, { note: e.target.value })} />
              {h.name === lateSleep && <label className="mt-2 block">Mấy giờ ngủ?
                <input type="time" className={input} value={h.bedtime} onChange={e => update(h.name, { bedtime: e.target.value })} />
              </label>}
            </>}
          </div>)}
        </section>
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      </fieldset>
      <footer className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-[#EFE8D8] bg-white p-3">
        {!!(day?.sports.length || day?.habits.length) && <button type="button" className="mr-auto text-xs font-bold text-rose-700" disabled={busy} onClick={() => save({ type: "activity", date }, true)}>Xóa ngày này</button>}
        <button type="button" className={subtle} disabled={busy} onClick={close}>Hủy</button>
        <button className={primary} disabled={busy || (!selected.length && !habits.length && !name.trim())}>{busy ? "Đang lưu…" : "Lưu ngày"}</button>
      </footer>
    </form>
  </dialog>;
}
