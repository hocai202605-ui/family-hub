import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { kinds, people, statuses, type Day, type HealthData, type Person } from "@/lib/health";
import { loadHealth, primary, subtle, type Editor, type Save } from "./health-ui";

const names = {
  weight: "Cập nhật cân nặng (kg)", medical: "Ghi nhận mới",
  sleep: "Ghi giấc ngủ", profile: "Cập nhật tổng quan y tế", targets: "Mục tiêu sinh hoạt",
};
const field = "mt-1.5 block w-full min-w-0 rounded-lg border border-[#EFE8D8] bg-white px-3 py-2.5 text-sm font-normal focus:outline-teal-600";
type Props = {
  member: Person; today: string; month: string; data: HealthData; editor: Exclude<Editor, { type: "activity" }>;
  save: Save; close: () => void; busy: boolean; error: string;
};

export function HealthEditor({ member, today, month, data, editor, save, close, busy, error }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { type } = editor;
  const { profile } = data;
  const { record } = editor;
  const [date, setDate] = useState(record?.date ?? editor.date ?? today);
  const [other, setOther] = useState<{ month: string; days: Day[] }>();
  const [warning, warn] = useState("");
  const selectedMonth = date.slice(0, 7);
  const remote = !!date && ["sleep", "weight"].includes(type) && date !== today && selectedMonth !== month;
  const loading = remote && other?.month !== selectedMonth;
  const day = (remote ? other?.days : data.days)?.find(d => d.date === date);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    loadHealth(member, selectedMonth, controller.signal).then(result => {
      if (!controller.signal.aborted) setOther({ month: selectedMonth, days: result.days });
    }).catch(() => { if (!controller.signal.aborted) warn("Không tải được ngày đã chọn. Vui lòng chọn lại ngày."); });
    return () => controller.abort();
  }, [loading, member, selectedMonth]);

  function submit(form: HTMLFormElement) {
    const values = new FormData(form);
    const text = (key: string) => String(values.get(key) ?? "").trim();
    const numeric = (key: string) => Number(text(key));
    warn("");
    switch (type) {
      case "weight": return save({ type, date, weight: numeric("weight") });
      case "sleep":
        if (text("sleepStart") === text("sleepEnd")) return warn("Giờ ngủ và giờ dậy phải khác nhau.");
        return save({ type, date, sleepStart: text("sleepStart"), sleepEnd: text("sleepEnd") });
      case "medical":
        if (!text("title")) return warn("Nhập nội dung khám, tên mũi tiêm hoặc đơn thuốc.");
        return save({ type, date, id: record?.id, kind: text("kind"), title: text("title"), details: text("details"), status: text("status") });
      case "profile": return save({ type, blood: text("blood"), allergies: text("allergies"), notes: text("notes") });
      case "targets": {
        const bedtime = text("bedtime"), wakeTime = text("wakeTime");
        if ((bedtime || wakeTime) && (!bedtime || !wakeTime || bedtime === wakeTime)) return warn("Cần nhập đủ hai giờ ngủ và dậy khác nhau.");
        return save({ type, runGoal: numeric("runGoal"), waterGoal: numeric("waterGoal") || null, bedtime, wakeTime });
      }
    }
  }

  return <dialog ref={dialog} onCancel={e => busy ? e.preventDefault() : close()} aria-labelledby="health-heading"
    className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-2xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/40">
    <form onSubmit={e => { e.preventDefault(); if (!busy && !loading) submit(e.currentTarget); }}>
      <div className="flex items-center justify-between gap-2 border-b border-[#EFE8D8] bg-[#FEF9EC] p-4">
        <div>
          <p className="text-xs font-semibold text-teal-800">{people[member]}</p>
          <h2 id="health-heading" className="mt-1 font-bold">{record ? "Sửa hồ sơ y tế" : names[type]}</h2>
        </div>
        <button type="button" aria-label="Đóng" className={subtle} disabled={busy} onClick={close}><X size={16} /></button>
      </div>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 p-4 text-sm font-medium [&>label]:min-w-0">
        {type !== "profile" && type !== "targets" && <label>{type === "medical" ? "Ngày hẹn" : type === "sleep" ? "Ngày thức dậy" : "Ngày ghi nhận"}
          <input type="date" className={field} min="1000-01-01" max="9999-12-31" required value={date} onChange={e => { setDate(e.target.value); warn(""); }} />
        </label>}
        {loading && !warning && <p>Đang tải dữ liệu ngày…</p>}
        {!loading && type === "weight" && <label key={date}>Cân nặng (kg)
          <input className={field} name="weight" required type="number" inputMode="decimal" min="0.01" step="0.01" max="1000" defaultValue={day?.weight ?? ""} />
        </label>}
        {!loading && type === "sleep" && <div className="grid grid-cols-2 gap-2" key={date}>
          <label className="min-w-0">Giờ ngủ<input className={field} type="time" required name="sleepStart" defaultValue={day?.sleepStart ?? profile.bedtime} /></label>
          <label className="min-w-0">Giờ dậy<input className={field} type="time" required name="sleepEnd" defaultValue={day?.sleepEnd ?? profile.wakeTime} /></label>
        </div>}
        {type === "targets" && <>
          <label>Mục tiêu chạy mỗi tháng (km)<input type="number" required className={field} name="runGoal" step="0.1" min="0.1" defaultValue={profile.runGoal} /></label>
          <label>Mục tiêu nước mỗi ngày (lít)<input type="number" className={field} name="waterGoal" step="0.01" min="0.01" defaultValue={profile.waterGoal ?? ""} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="min-w-0">Giờ ngủ<input type="time" className={field} name="bedtime" defaultValue={profile.bedtime} /></label>
            <label className="min-w-0">Giờ thức dậy<input type="time" className={field} name="wakeTime" defaultValue={profile.wakeTime} /></label>
          </div>
        </>}
        {type === "profile" && <>
          <label>Nhóm máu<input className={field} name="blood" maxLength={24} defaultValue={profile.blood} /></label>
          <label>Dị ứng<textarea className={field} name="allergies" maxLength={500} defaultValue={profile.allergies} /></label>
          <label>Lưu ý theo dõi<textarea className={field} name="notes" maxLength={1000} defaultValue={profile.notes} /></label>
        </>}
        {type === "medical" && <>
          <label>Phân loại<select className={field} name="kind" defaultValue={record?.kind ?? editor.kind ?? kinds[0]}>{kinds.map(k => <option key={k}>{k}</option>)}</select></label>
          <label>Nội dung khám / Tên mũi tiêm / Đơn thuốc<input className={field} name="title" maxLength={200} required defaultValue={record?.title} /></label>
          <label>Cơ sở / Ghi chú<textarea className={field} name="details" maxLength={2000} defaultValue={record?.details} /></label>
          <label>Trạng thái<select className={field} name="status" defaultValue={record?.status ?? statuses[0]}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
        </>}
        {(warning || error) && <p role="alert" className="text-xs text-rose-700">{warning || error}</p>}
      </fieldset>
      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-[#EFE8D8] bg-white p-4">
        <button type="button" className={subtle} disabled={busy} onClick={close}>Hủy</button>
        <button className={primary} disabled={busy || loading}>{busy ? "Đang lưu…" : "Lưu"}</button>
      </div>
    </form>
  </dialog>;
}
