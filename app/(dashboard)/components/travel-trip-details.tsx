import { useEffect, useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { dateLabel, dateSpan, groups, money, packing, spent, type Activity, type CategoryOption } from "@/lib/travel/trips";
import { Amount, Bar, card, Dialog, field, pill, primary, readAmount, secondary, Status, strip, type TabProps } from "./travel-trip-ui";

const tabs = ["Lịch trình", "Ngân sách & Chi phí", "Checklist mang đồ", "Nhật ký & Kỷ niệm"];
const danger = "inline-flex shrink-0 items-center gap-1 rounded-lg p-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50";
type Props = TabProps & { close: () => void; edit: () => void; categories: CategoryOption[] | null; error: string };

export function TripDetails({ trip, busy, save, close, edit, categories, error }: Props) {
  const [tab, setTab] = useState(0);
  const [journal, setJournal] = useState(trip.journal);
  const dirty = journal !== trip.journal;
  useEffect(() => {
    if (!dirty || busy || error) return;
    const timer = setTimeout(() => { void save({ type: "journal", journal }); }, 650);
    return () => clearTimeout(timer);
  }, [busy, dirty, error, journal, save]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = ""; }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function leave(next: () => void) {
    if (busy) return;
    if (!dirty || await save({ type: "journal", journal })) next();
  }
  const props = { trip, busy, save };
  return <Dialog wide label="Chi tiết chuyến đi" close={() => leave(close)}>
    <div className="sticky top-0 z-10 border-b border-[#EFE8D8] bg-[#FFF9EC] p-3 md:p-4">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600"><Status value={trip.status} />{dateSpan(trip)}</div>
          <h2 className="line-clamp-2 break-words text-lg font-bold" title={trip.title}>{trip.title}</h2>
          <p className="text-xs font-medium text-slate-600">{trip.members.join(" · ")}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button className={secondary} disabled={busy} onClick={() => leave(edit)} aria-label="Sửa chuyến đi"><Pencil size={15} /></button>
          <button className={secondary} disabled={busy} onClick={() => leave(close)} aria-label="Đóng"><X size={16} /></button>
        </div>
      </header>
      <div className={strip + " mt-3"}>{tabs.map((name, i) =>
        <button key={name} className={pill} disabled={busy} aria-pressed={i === tab} onClick={e => {
          e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
          const dialog = e.currentTarget.closest("dialog");
          void leave(() => { setTab(i); dialog?.scrollTo({ top: 0 }); });
        }}>{name}</button>)}</div>
      {error && <div role="alert" className="mt-2 text-xs text-rose-700">{error}
        {dirty && <div className="mt-2 flex gap-2">
          <button className={secondary} onClick={() => save({ type: "journal", journal })}>Thử lưu lại</button>
          <button className={secondary} onClick={() => { if (window.confirm("Bỏ phần nhật ký chưa lưu?")) close(); }}>Bỏ thay đổi</button>
        </div>}
      </div>}
    </div>
    <div className="space-y-3 p-3 md:p-4">
      {tab === 0 && <Itinerary {...props} />}
      {tab === 1 && <Expenses {...props} categories={categories} />}
      {tab === 2 && <Packing {...props} />}
      {tab === 3 && <>
        <textarea aria-label="Nhật ký & Kỷ niệm" maxLength={50000} value={journal} onChange={e => setJournal(e.target.value)}
          placeholder="Cảm xúc, quán ăn ngon, kinh nghiệm đưa bé đi cùng…" className={field + " min-h-[36vh] resize-y leading-6"} />
        <p role="status" className="text-right text-xs text-slate-500">{busy ? "Đang lưu…" : dirty ? "Chưa lưu" : "Đã lưu"}</p>
      </>}
    </div>
  </Dialog>;
}

function ActivityForm({ initial, busy, submit }: { initial?: Activity; busy: boolean; submit: (item: Activity) => Promise<boolean> }) {
  return <form className={"grid grid-cols-[100px_minmax(0,1fr)] gap-2 " + (initial ? "" : "md:grid-cols-[100px_1fr_1fr_auto]")} onSubmit={async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const title = String(data.get("title")).trim();
    if (title && await submit({ title, note: String(data.get("note")).trim(), time: String(data.get("time")), done: initial?.done ?? false })) form.reset();
  }}>
    <input type="time" className={field} name="time" required aria-label="Giờ" defaultValue={initial?.time ?? "08:00"} />
    <input className={field} name="title" aria-label="Tên hoạt động" required pattern=".*\S.*" maxLength={200} defaultValue={initial?.title} placeholder="Tên hoạt động" />
    <input className={field + " col-span-2" + (initial ? "" : " md:col-span-1")} name="note" aria-label="Ghi chú" maxLength={1000} defaultValue={initial?.note} placeholder="Ghi chú" />
    <button disabled={busy} className={primary + " col-span-2" + (initial ? "" : " md:col-span-1")}>{initial ? "Lưu" : <><Plus size={14} />Thêm</>}</button>
  </form>;
}

function Itinerary({ trip, save, busy }: TabProps) {
  const [editing, edit] = useState<{ day: number; index: number }>();
  const [failed, setFailed] = useState(false);
  function write(day: number, items: Activity[]) {
    const sorted = [...items].sort((a,b) => a.time.localeCompare(b.time));
    return save({ type: "days", days: trip.days.map((list, i) => i === day ? sorted : list) });
  }
  function replace(day: number, index: number, item: Activity) {
    return write(day, trip.days[day].map((a, i) => i === index ? item : a));
  }
  return <>
    {trip.days.map((items, day) => <section key={day} className={card + " space-y-3"}>
      <div className="flex items-center justify-between">
        <h3 className="font-bold">Ngày {day + 1}</h3>
        <button className={danger} disabled={busy} onClick={() => {
          if (window.confirm("Xóa Ngày " + (day + 1) + " cùng tất cả hoạt động trong ngày?")) {
            void save({ type: "days", days: trip.days.filter((_, i) => i !== day) });
          }
        }}><Trash2 size={14} />Xóa ngày</button>
      </div>
      <ul className="divide-y divide-[#EFE8D8]">
        {items.map((a, i) => <li key={i} className="flex items-start gap-2 py-2">
          <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 size-4 shrink-0 accent-teal-700" aria-label={"Đã đi · " + a.title}
              checked={a.done} disabled={busy} onChange={e => replace(day, i, { ...a, done: e.target.checked })} />
            <span className="font-semibold tabular-nums text-teal-800">{a.time}</span>
            <span className="min-w-0 break-words"><span className={a.done ? "text-slate-500 line-through" : "font-medium"}>{a.title}</span>
              {a.note && <span className="mt-1 block text-xs text-slate-500">{a.note}</span>}
              {a.done && <span className="block text-xs text-teal-700">Đã đi</span>}
            </span>
          </label>
          <button disabled={busy} aria-label={"Sửa " + a.title} className="p-2" onClick={() => { setFailed(false); edit({ day, index: i }); }}><Pencil size={15} /></button>
          <button disabled={busy} aria-label={"Xóa " + a.title} className={danger} onClick={() => {
            if (window.confirm("Xóa hoạt động này?")) void write(day, items.filter((_, n) => n !== i));
          }}><Trash2 size={15} /></button>
        </li>)}
      </ul>
      <ActivityForm busy={busy} submit={item => write(day, [...items, item])} />
    </section>)}
    <button className={secondary + " w-full"} disabled={busy} onClick={() => save({ type: "days", days: [...trip.days, []] })}><Plus size={15} />Thêm ngày mới vào lịch trình</button>
    {editing && <Dialog label="Sửa hoạt động" close={() => { if (!busy) edit(undefined); }}>
      <div className="space-y-3 p-4">
        <header className="flex items-center justify-between"><h3 className="font-bold">Sửa hoạt động</h3><button disabled={busy} aria-label="Đóng chỉnh sửa" className={secondary} onClick={() => edit(undefined)}><X size={16} /></button></header>
        <ActivityForm initial={trip.days[editing.day][editing.index]} busy={busy} submit={async item => {
          const ok = await replace(editing.day, editing.index, item);
          if (ok) edit(undefined);
          setFailed(!ok);
          return ok;
        }} />
        {failed && <p role="alert" className="text-sm text-rose-700">Không lưu được hoạt động. Hãy kiểm tra lại chuyến đi.</p>}
      </div>
    </Dialog>}
  </>;
}

function Packing({ trip, save, busy }: TabProps) {
  const { count, total, progress } = packing(trip);
  return <section className={card + " space-y-3"}>
    <h3 className="text-sm font-semibold">Chuẩn bị đồ · {count}/{total} ({progress}%)</h3>
    <Bar value={progress} />
    <form className="flex gap-2" onSubmit={async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const text = String(new FormData(form).get("text")).trim();
      if (text && await save({ type: "checklist", checklist: [...trip.checklist, { text, done: false }] })) form.reset();
    }}>
      <input name="text" required pattern=".*\S.*" maxLength={200} aria-label="Tên đồ cần mang" className={field} placeholder="Tên đồ cần mang..." />
      <button disabled={busy} className={primary}><Plus size={14} />Thêm</button>
    </form>
    <ul className="divide-y divide-[#EFE8D8]">{trip.checklist.map((item, index) => <li key={index} className="flex items-center justify-between gap-2 py-1">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={item.done} disabled={busy} className="size-4 shrink-0 accent-teal-700"
          onChange={() => save({ type: "checklist", checklist: trip.checklist.map((v, i) => index === i ? { ...v, done: !v.done } : v) })} />
        <span className={"min-w-0 break-words " + (item.done ? "text-slate-400 line-through" : "")}>{item.text}</span>
      </label>
      <button disabled={busy} className={danger} aria-label={"Xóa " + item.text} onClick={() => save({ type: "checklist", checklist: trip.checklist.filter((_, i) => i !== index) })}><Trash2 size={16} /></button>
    </li>)}</ul>
  </section>;
}

function Expenses({ trip, save, busy, categories }: TabProps & { categories: CategoryOption[] | null }) {
  const [warning, warn] = useState("");
  const [reset, setReset] = useState(0);
  const [message, notify] = useState("");
  const actual = spent(trip);
  const pending = trip.costs.filter(c => !c.expenseId);
  const sum = pending.reduce((total, c) => total + c.amount, 0);
  return <>
    <div className="grid grid-cols-3 gap-1.5 md:gap-3">
      {[["Dự toán", trip.budget], ["Đã chi", actual], ["Còn lại", trip.budget - actual]].map(([label, amount]) =>
        <div key={label} className="min-w-0 rounded-xl border border-[#EFE8D8] bg-white p-2 md:p-3">
          <div className="text-xs text-slate-500">{label}</div>
          <div className={"mt-1 break-words text-xs font-bold tabular-nums md:text-base " + (Number(amount) < 0 ? "text-rose-700" : "")}>{money(Number(amount))}</div>
        </div>)}
    </div>
    <section className={card + " space-y-3"}>
      <form className="grid grid-cols-2 gap-2 md:grid-cols-4" onSubmit={async e => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const amount = readAmount(form);
        const title = String(form.get("title")).trim();
        if (!title || !amount || amount > 2147483647) return warn("Nhập tên và số tiền từ 1 đến 2.147.483.647 đ.");
        warn("");
        notify("");
        if (await save({ type: "cost", cost: { amount, title, date: String(form.get("date")), group: form.get("group") as typeof groups[number] } })) setReset(reset + 1);
      }}>
        <select className={field} name="group" aria-label="Nhóm chi">{groups.map(g => <option key={g}>{g}</option>)}</select>
        <input type="date" name="date" aria-label="Ngày chi" className={field} required defaultValue={trip.start} />
        <input key={"title" + reset} name="title" className={field + " col-span-2"} placeholder="Tên khoản chi" aria-label="Tên khoản chi" required maxLength={200} />
        <div className="md:col-span-2"><Amount key={reset} required /></div>
        <button disabled={busy} className={primary + " md:col-span-2"}><Plus size={15} />Thêm</button>
      </form>
      {warning && <p role="alert" className="text-xs text-rose-700">{warning}</p>}
      {!trip.costs.length && <p className="py-3 text-center text-sm text-slate-500">Chưa có khoản chi.</p>}
      <ul className="divide-y divide-[#EFE8D8]">
        {trip.costs.map((c,i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <div className="min-w-0 flex-1 break-words">
            <b>{c.title}</b>
            <p className="text-xs text-slate-500">{c.group} · {dateLabel(c.date)}</p>
            {c.expenseId && <span className="inline-flex items-center gap-1 text-xs text-teal-700"><Check size={12} />Đã đồng bộ</span>}
          </div>
          <span className="font-semibold tabular-nums">{money(c.amount)}</span>
          {!c.expenseId && <button disabled={busy} className={danger} aria-label={"Xóa " + c.title} onClick={() => {
            if (window.confirm("Xóa khoản chi này?")) void save({ type: "removeCost", index: i });
          }}><Trash2 size={15} /></button>}
        </li>)}
      </ul>
    </section>
    <form className="space-y-2 rounded-xl border border-[#EFE8D8] bg-[#FFF9EC] p-3" onSubmit={async e => {
      e.preventDefault();
      const category = String(new FormData(e.currentTarget).get("category"));
      if (await save({ type: "sync", category })) notify("Đã chuyển " + pending.length + " khoản sang Chi tiêu tháng.");
    }}>
      <p className="text-xs font-medium">{pending.length} khoản chưa đồng bộ · {money(sum)} · Người chi Gia đình</p>
      <p className="text-xs text-slate-600">Mỗi khoản được ghi theo ngày chi và chỉ chuyển một lần.</p>
      {categories?.length ? <label className="block space-y-1 text-xs">Danh mục thuộc lọ Hưởng thụ
        <select className={field} name="category" required defaultValue={categories.find(c => c.label === "Du lịch")?.id ?? ""}>
          <option value="" disabled>Chọn danh mục chi</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label> : <p className="text-xs text-amber-900">{categories ? "Hãy gán danh mục chi cho lọ Hưởng thụ trước khi đồng bộ." : "Cần quyền Chi tiêu tháng để đồng bộ."}</p>}
      <div className="flex justify-end"><button disabled={busy || !pending.length || !categories?.length} className={primary}>Đồng bộ sang Chi tiêu tháng</button></div>
      {message && <p className="text-xs text-teal-700" role="status">{message}</p>}
    </form>
  </>;
}
