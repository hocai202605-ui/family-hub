import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { members, statuses, type Change, type Trip, type TripInfo } from "@/lib/travel/trips";

export const card = "min-w-0 rounded-2xl border border-[#EFE8D8] bg-white p-4 shadow-sm";
export const primary = "inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50";
export const secondary = "inline-flex items-center justify-center gap-1 rounded-lg border border-[#EFE8D8] bg-white px-3 py-2 text-xs font-semibold hover:bg-amber-50 disabled:opacity-50";
export const field = "block w-full min-w-0 rounded-lg border border-[#E5DFD0] bg-white px-2.5 py-2 text-sm font-normal focus:outline-teal-600";
export const strip = "no-scrollbar flex min-w-0 gap-1.5 overflow-x-auto scroll-smooth";
export const pill = "shrink-0 rounded-full border border-[#EFE8D8] bg-white px-3 py-2 text-xs font-semibold text-slate-600 aria-pressed:border-teal-700 aria-pressed:bg-teal-700 aria-pressed:text-white";
export type Save = (change: Change) => Promise<boolean>;
export type TabProps = { trip: Trip; save: Save; busy: boolean };

export function Status({ value }: { value: Trip["status"] }) {
  const tone = value === "Sắp đi" ? "bg-sky-50 text-sky-800" : value === "Lên kế hoạch" ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-800";
  return <span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-semibold " + tone}>{value}</span>;
}

export function Bar({ value }: { value: number }) {
  return <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
    <div className={"h-full rounded-full transition-all " + (value > 100 ? "bg-rose-500" : "bg-teal-500")} style={{ width: Math.min(100, value) + "%" }} />
  </div>;
}

export function Dialog({ children, close, label, wide }: { children: ReactNode; close: () => void; label: string; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog ref={ref} aria-label={label} onCancel={e => { e.preventDefault(); close(); }}
    className={"max-h-[92dvh] w-[calc(100%-1.25rem)] overflow-y-auto overscroll-contain rounded-2xl bg-[#FFFDF7] p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/40 " + (wide ? "max-w-3xl" : "max-w-lg")}>
    {children}
  </dialog>;
}

export function Amount({ initial = 0, required = false }: { initial?: number; required?: boolean }) {
  const [digits, setDigits] = useState(initial ? String(initial) : "");
  return <input className={field} aria-label="Số tiền (đ)" name="amount" inputMode="numeric" placeholder="Số tiền (đ)" required={required}
    value={digits ? Number(digits).toLocaleString("vi-VN") : ""}
    onChange={e => setDigits(e.target.value.replace(/\D/g, "").replace(/^0+/, ""))} />;
}

export const readAmount = (form: FormData) => Number(String(form.get("amount")).replace(/\D/g, ""));
export function TripForm({ initial, date, close, submit, busy, error }: {
  initial?: Trip; date: string; close: () => void; submit: (info: TripInfo) => void; busy: boolean; error: string;
}) {
  const [start, setStart] = useState(initial?.start ?? date);
  const [end, setEnd] = useState(initial?.end ?? date);
  const [warning, warn] = useState("");
  const heading = initial ? "Sửa chuyến đi" : "Thêm chuyến đi mới";
  return <Dialog label={heading} close={close}>
    <form className="space-y-4 p-4 md:p-6" onSubmit={e => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const selected = members.filter(m => form.has(m));
      const title = String(form.get("title")).trim();
      if (!title || !selected.length) return warn("Nhập tên và chọn ít nhất một thành viên.");
      if (readAmount(form) > 1e12) return warn("Ngân sách tối đa 1.000.000.000.000 đ.");
      warn("");
      submit({ title, start, end, status: form.get("status") as Trip["status"], budget: readAmount(form), members: selected });
    }}>
      <header className="flex items-center justify-between"><h2 className="font-bold">{heading}</h2>
        <button className={secondary} type="button" aria-label="Đóng" onClick={close}><X size={16} /></button>
      </header>
      <fieldset disabled={busy} className="grid min-w-0 grid-cols-2 gap-3 text-xs font-semibold [&_label]:min-w-0 [&_label]:space-y-1.5">
        <label className="col-span-2">Tên chuyến đi *<input required name="title" maxLength={200} className={field} defaultValue={initial?.title} placeholder="Đà Nẵng · Hội An" /></label>
        <label>Ngày đi<input required className={field} type="date" min="1000-01-01" max="9999-12-31" value={start}
          onChange={e => { setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value); }} /></label>
        <label>Ngày về<input required className={field} type="date" min={start} max="9999-12-31" value={end} onChange={e => setEnd(e.target.value)} /></label>
        <label className="col-span-2">Trạng thái<select className={field} name="status" defaultValue={initial?.status}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="col-span-2">Ngân sách dự kiến (đ)<Amount initial={initial?.budget} /></label>
        <div className="col-span-2 space-y-2">Thành viên
          <div className="grid grid-cols-4 gap-1.5">{members.map(m => <label key={m} className="flex items-center justify-center gap-1 rounded-lg border bg-white py-2.5">
            <input type="checkbox" className="accent-teal-700" name={m} defaultChecked={initial ? initial.members.includes(m) : true} />{m}
          </label>)}</div>
        </div>
      </fieldset>
      {(warning || error) && <p role="alert" className="text-sm text-rose-700">{warning || error}</p>}
      <footer className="flex justify-end gap-2"><button type="button" className={secondary} onClick={close}>Hủy</button>
        <button className={primary} disabled={busy}>{busy ? "Đang lưu…" : initial ? "Lưu thay đổi" : "Tạo chuyến đi"}</button>
      </footer>
    </form>
  </Dialog>;
}
