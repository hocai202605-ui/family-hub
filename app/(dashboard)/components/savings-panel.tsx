"use client";

import { useState } from "react";
import { formatDisplayDate } from "@/lib/display-date";
import { savingMaturityDate } from "@/lib/investment-monthly-history";
import { assetPresentValue, projectedInterest, savingCashFlow } from "@/lib/investment-value";
import type { Investment } from "./investment-dashboard";
import { Icon } from "./icons";

const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format;
const signed = (value: number) => (value > 0 ? "+" : "") + money(value);
const owners = { CK: "Chồng", VK: "Vợ", GIA_DINH: "Gia đình", CON: "Con" };
const filters = {
  all: "Tất cả",
  saving: "Tiền tiết kiệm",
  overdraft: "Tiền thấu chi",
  received: "Thưởng / Lãi",
  paid: "Trả lãi thấu chi",
};
const card = "min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm";
const button = "rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors";
const badge = "inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold";

function category(item: Investment) {
  if (item.type === "SAVING") return item.sourceType ?? "saving";
  return item.type === "CAKE_BONUS" ? "received" : "paid";
}

function interest(item: Investment) {
  return projectedInterest(item.purchasePrice * item.quantity, item.interestRate ?? 0, Number(item.term));
}

function SavingsSummary({ items }: { items: Investment[] }) {
  let capital = 0;
  let overdraft = 0;
  let projected = 0;
  let received = 0;
  let paid = 0;
  for (const item of items) {
    const flow = savingCashFlow(item);
    if (flow !== null) {
      if (flow > 0) received += flow;
      else paid -= flow;
    } else {
      if (item.sourceType === "overdraft") overdraft += item.purchasePrice * item.quantity;
      else capital += assetPresentValue(item);
      projected += interest(item);
    }
  }
  const profit = received - paid;
  const metrics = [
    { label: "Vốn tiền tiết kiệm", amount: capital, style: "bg-slate-50 text-slate-900" },
    { label: "Giá trị cộng vào Tổng TS", amount: capital + profit, style: "bg-emerald-50 text-emerald-900" },
    { label: "Tiền thấu chi đang gửi", amount: overdraft, style: "bg-amber-50 text-amber-900", hint: "Không cộng TS" },
    { label: "Lãi dự kiến", amount: projected, style: "bg-slate-50 text-slate-800", hint: "Chỉ xem, không cộng TS" },
  ];
  return (
    <aside className={card + " p-3 md:sticky md:top-36 md:col-span-4 md:col-start-9 md:row-start-1 lg:top-20"}>
      <h2 className="mb-3 font-bold">Tổng kết Tiết kiệm</h2>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-1">
        {metrics.map(({ label, amount, style, hint }) => (
          <div key={label} className={"min-w-0 rounded-lg p-2.5 " + style}>
            <dt className="text-xs font-medium">{label}</dt>
            <dd className="mt-1 break-words text-base font-bold tabular-nums xl:text-xl">{money(amount)}</dd>
            {hint && <dd className="mt-0.5 text-[11px]">{hint}</dd>}
          </div>
        ))}
      </dl>
      <div className="mt-3 border-t border-slate-100 pt-3 text-xs leading-5">
        <p className="flex flex-wrap justify-between gap-x-2 font-semibold">Lợi nhuận ròng
          <strong className={profit < 0 ? "text-rose-700" : "text-emerald-700"}>{signed(profit)}</strong>
        </p>
        <p className="text-slate-600">Thưởng {signed(received)} · Trả lãi {signed(-paid)}</p>
      </div>
    </aside>
  );
}

type Props = {
  items: Investment[];
  incomeOnly: boolean;
  today: string;
  error: string | null;
  onCreate: () => void;
  onCashFlow: () => void;
  onEdit: (item: Investment) => void;
  onDelete: (item: Investment) => void;
};

function EntryList({ title, items, books, incomeOnly, onEdit, onDelete }: Pick<Props, "items" | "incomeOnly" | "onEdit" | "onDelete"> & { title: string; books: boolean }) {
  return (
    <section className={card + " overflow-hidden"}>
      <h3 className="px-3 py-3 text-sm font-bold">{title} <span className="font-medium text-slate-500">({items.length})</span></h3>
      {!items.length ? <p className="px-3 pb-4 text-sm text-slate-500">Chưa có dữ liệu phù hợp.</p> : (
        <table className="block w-full text-left text-xs md:table md:table-fixed">
          <thead className="hidden bg-slate-50 text-slate-600 md:table-header-group">
            <tr>
              <th className="p-2">{books ? "Sổ / Người quản lý" : "Nội dung / Người quản lý"}</th>
              <th className="w-[23%] p-2">{books ? "Ngày gửi / Đáo hạn dự kiến" : "Ngày"}</th>
              <th className="w-[29%] p-2 text-right">{books ? "Số tiền gửi / Lãi dự kiến" : "Số tiền"}</th>
              <th className="w-16 p-1 text-center">Thao tác</th>
            </tr>
          </thead>
          <tbody className="grid gap-2 px-2 pb-2 md:table-row-group">
            {items.map((item) => {
              const kind = category(item);
              const borrowed = kind === "overdraft";
              const outgoing = !incomeOnly && kind === "paid";
              const maturity = books ? savingMaturityDate(item.date, item.term) : null;
              const label = incomeOnly ? (item.type === "COMMISSION" ? "Hoa hồng" : "Thưởng ngoài")
                : books ? filters[kind] : outgoing ? "− Trả lãi thấu chi" : "+ Thưởng / Lãi";
              const tone = borrowed ? "bg-amber-100 text-amber-900" : outgoing ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800";
              return (
                <tr key={item.id} className={"grid min-w-0 items-center rounded-lg border p-3 md:table-row md:border-x-0 md:border-b-0 " +
                  (books ? "grid-cols-2 " : "grid-cols-[minmax(0,1fr)_auto] gap-x-2 ") +
                  (borrowed ? "border-l-4 border-amber-400 bg-amber-50/80 md:border-l-4" : "border-slate-200 bg-white")}>
                  <td className={(books ? "col-span-2 " : "") + "min-w-0 [overflow-wrap:anywhere] md:p-2"}>
                    <strong className="text-sm">{item.name}</strong>
                    {item.note && <p className="mt-0.5 italic text-slate-500">{item.note}</p>}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <span className={badge + " " + tone}>{label}</span>
                      {borrowed && <span className="text-[10px] font-semibold text-amber-800">Không cộng TS</span>}
                      <span className={badge + " bg-slate-100 text-slate-700"}>{owners[item.member]}</span>
                    </div>
                  </td>
                  <td className={(books ? "py-2 " : "col-start-1 row-start-2 ") + "leading-5 text-slate-600 md:p-2"}>
                    <span className="md:hidden">{books ? "Ngày gửi " : ""}</span>{formatDisplayDate(item.date)}
                    {books && <p><span className="md:hidden">Đáo hạn </span>{maturity ? formatDisplayDate(maturity) : "—"}</p>}
                  </td>
                  <td className={(books ? "" : "col-start-2 row-start-1 max-md:max-w-[8rem] ") + "min-w-0 break-words py-2 text-right tabular-nums md:p-2"}>
                    <strong className={books ? "text-slate-950" : outgoing ? "text-rose-700" : "text-emerald-700"}>
                      {books ? money(item.purchasePrice * item.quantity) : signed(assetPresentValue(item))}
                    </strong>
                    {books && <>
                      <p className="my-1 text-slate-600">{item.interestRate ?? 0}%/năm · {item.term ?? "—"} tháng</p>
                      <p className="text-[11px] text-slate-600">Lãi dự kiến (chỉ xem)</p>
                      <span className="font-medium">{signed(interest(item))}</span>
                    </>}
                  </td>
                  <td className={books ? "col-span-2 text-center" : "text-center"}>
                    <div className="flex justify-end gap-1 md:flex-col md:items-center xl:flex-row xl:justify-center">
                      <button type="button" aria-label={"Sửa " + item.name} title="Sửa" onClick={() => onEdit(item)} className="flex items-center gap-1 rounded-md p-1.5 text-slate-700 hover:bg-slate-100"><Icon name="edit" className="h-4 w-4" /><span className="md:hidden">Sửa</span></button>
                      <button type="button" aria-label={"Xóa " + item.name} title="Xóa" onClick={() => onDelete(item)} className="flex items-center gap-1 rounded-md p-1.5 text-rose-700 hover:bg-rose-50"><Icon name="trash" className="h-4 w-4" /><span className="md:hidden">Xóa</span></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function SavingsPanel({ items, today, incomeOnly, error, onCreate, onCashFlow, onEdit, onDelete }: Props) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const search = query.trim().toLocaleLowerCase("vi");
  const visible = items.filter((item) => (filter === "all" || category(item) === filter) &&
    [item.name, item.note].some((text) => text.toLocaleLowerCase("vi").includes(search)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const current = items.filter((item) => item.date <= today);
  const actions = { onEdit, onDelete, incomeOnly };
  return (
    <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-12">
      {!incomeOnly && <SavingsSummary items={current} />}
      <div className={"grid min-w-0 gap-3 md:row-start-1 " + (incomeOnly ? "md:col-span-12" : "md:col-span-8")}>
        <div className={card + " space-y-3 p-3"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{incomeOnly ? "Thu nhập khác" : "Tiết kiệm"}</h2>
            <div className="flex flex-wrap gap-2">
              {!incomeOnly && <button type="button" className={button + " border border-emerald-200 text-emerald-800 hover:bg-emerald-50"} onClick={onCashFlow}>+ Ghi thưởng / trả lãi</button>}
              <button type="button" className={button + " bg-emerald-700 text-white hover:bg-emerald-800"} onClick={onCreate}>{incomeOnly ? "+ Thêm thu nhập" : "+ Thêm Tiết kiệm"}</button>
            </div>
          </div>
          {incomeOnly && <p className="text-sm">Tổng thu nhập khác <strong>{money(current.reduce((sum, item) => sum + assetPresentValue(item), 0))}</strong></p>}
          <input type="search" aria-label="Tìm theo tên hoặc ghi chú" placeholder={incomeOnly ? "Tìm khoản thu, ghi chú…" : "Tìm tên sổ, khoản hoặc ghi chú…"} value={query} onChange={(event) => setQuery(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          {!incomeOnly && <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] md:flex-wrap [&::-webkit-scrollbar]:hidden">
            {Object.entries(filters).map(([key, label]) => (
              <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)} className={"shrink-0 rounded-full px-3 py-2 text-xs font-semibold " + (filter === key ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>{label}</button>
            ))}
          </div>}
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        </div>
        {!incomeOnly && !["received", "paid"].includes(filter) && <EntryList {...actions} title="Sổ tiết kiệm" books items={visible.filter((item) => item.type === "SAVING")} />}
        {!["saving", "overdraft"].includes(filter) && <EntryList {...actions} title={incomeOnly ? "Các khoản thu" : "Dòng tiền liên quan (Thưởng & Trả lãi thấu chi)"} books={false} items={visible.filter((item) => item.type !== "SAVING")} />}
      </div>
    </div>
  );
}
