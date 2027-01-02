import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, LayoutGrid, Search, Table2 } from "lucide-react";
import { formatDisplayDate } from "@/lib/display-date";
import { assetKeys, assets, money, type CapitalRow } from "@/lib/yearly-investment";

const owners = { CK: "Chồng", VK: "Vợ", GIA_DINH: "Gia đình", CON: "Con" };
const field = "h-9 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:border-amber-500";
const badge = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium text-slate-800";

function AssetBadge({ asset }: Pick<CapitalRow, "asset">) {
  const { color, label } = assets[asset];
  return <span className={badge} style={{ backgroundColor: color + "1a" }}>
    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />{label}
  </span>;
}

function Owner({ member }: Pick<CapitalRow, "member">) {
  return <span className={badge + " bg-slate-100"}>{owners[member]}</span>;
}

function Content({ row }: { row: CapitalRow }) {
  return <div className="[overflow-wrap:anywhere]">
    <p className="font-semibold text-slate-900">{row.name}</p>
    {row.note && <p className="mt-0.5 text-xs italic text-slate-500">{row.note}</p>}
  </div>;
}

export function InvestmentHistory({ rows, month, setMonth }: {
  rows: CapitalRow[];
  month: number;
  setMonth: (month: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [asset, setAsset] = useState("");
  const [owner, setOwner] = useState("");
  const [ascending, setAscending] = useState(false);
  const [grid, setGrid] = useState(false);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 767px)");
    const sync = () => setGrid(mobile.matches);
    sync();
    mobile.addEventListener("change", sync);
    return () => mobile.removeEventListener("change", sync);
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("vi");
    return rows.filter(row =>
      (!month || row.month === month) &&
      (!owner || row.member === owner) &&
      (!asset || row.asset === asset) &&
      (!query || (row.name + " " + row.note).toLocaleLowerCase("vi").includes(query))
    ).sort((a, b) => (ascending ? 1 : -1) * a.date.localeCompare(b.date));
  }, [rows, month, owner, asset, search, ascending]);
  const total = filtered.reduce((sum, row) => sum + row.amount, 0);
  const hasFilters = Boolean(search || month || asset || owner);

  return (
    <section className="min-w-0 rounded-2xl border bg-white p-3 shadow-sm md:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Lịch sử giao dịch đầu tư</h2>
        <div className="flex w-full items-end justify-between gap-2 md:w-auto md:items-center md:gap-4">
          <p aria-live="polite" className="text-xs leading-5 text-slate-600">
            Hiển thị {filtered.length} giao dịch · Tổng: <b className="whitespace-nowrap tabular-nums text-slate-900">{money(total)}</b>
          </p>
          <div className="shrink-0">
            {filtered.length > 3 && <p className="mb-1 text-right text-[11px] text-slate-500 md:hidden">Vuốt để xem thêm</p>}
            <div className="flex rounded-lg bg-slate-100 p-1">
              {[Table2, LayoutGrid].map((View, i) => (
                <button key={i} type="button" aria-pressed={grid === Boolean(i)} onClick={() => setGrid(Boolean(i))}
                  className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-500 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-sm">
                  <View size={15} />{i ? "Grid" : "Table"}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="my-3 flex items-center gap-2 overflow-x-auto py-1 [scrollbar-width:thin]">
        <label className="relative min-w-[180px] flex-1">
          <Search className="absolute left-2 top-2.5 text-slate-400" size={16} />
          <input type="search" aria-label="Tìm tài sản, ghi chú" placeholder="Tìm tài sản, ghi chú" value={search}
            onChange={e => setSearch(e.target.value)} className={field + " w-full pl-8"} />
        </label>
        <select aria-label="Tháng" className={field} value={month} onChange={e => setMonth(Number(e.target.value))}>
          <option value={0}>Tất cả (12 tháng)</option>
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>Tháng {i + 1}</option>)}
        </select>
        <select aria-label="Loại tài sản" className={field} value={asset} onChange={e => setAsset(e.target.value)}>
          <option value="">Loại tài sản · Tất cả</option>
          {assetKeys.map(key => <option key={key} value={key}>{assets[key].label}</option>)}
        </select>
        <select aria-label="Người quản lý" className={field} value={owner} onChange={e => setOwner(e.target.value)}>
          <option value="">Người quản lý · Tất cả</option>
          {Object.entries(owners).map(([key, label]) => key !== "CON" || rows.some(row => row.member === key)
            ? <option key={key} value={key}>{label}</option> : null)}
        </select>
        {hasFilters && <button type="button" className="shrink-0 px-2 text-xs font-semibold text-amber-800"
          onClick={() => { setMonth(0); setSearch(""); setOwner(""); setAsset(""); }}>Xóa lọc</button>}
      </div>
      <div className="max-h-[420px] overflow-x-auto overflow-y-auto [scrollbar-width:thin] md:max-h-none">
        {!filtered.length ? <p className="rounded-lg bg-slate-50 py-8 text-center text-sm text-slate-500">Không có giao dịch phù hợp.</p>
        : grid ? (
          <div className="grid grid-cols-1 gap-3 text-sm md:grid-cols-2 lg:grid-cols-3">
            {filtered.map(row => (
              <article key={row.id} className="flex min-w-0 flex-col gap-3 rounded-xl border p-3">
                <div className="flex items-center justify-between gap-1 text-xs text-slate-500">
                  <AssetBadge asset={row.asset} />{formatDisplayDate(row.date)}
                </div>
                <Content row={row} />
                <div className="mt-auto flex flex-wrap items-center justify-between gap-1">
                  <b className="tabular-nums">{money(row.amount)}</b><Owner member={row.member} />
                </div>
              </article>
            ))}
          </div>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm text-slate-600">
            <thead className="sticky top-0 z-10 whitespace-nowrap bg-slate-100 text-xs [&_th]:p-3">
              <tr>
                <th aria-sort={ascending ? "ascending" : "descending"}>
                  <button type="button" className="flex items-center gap-1" onClick={() => setAscending(!ascending)}>
                    Ngày {ascending ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
                  </button>
                </th>
                <th className="whitespace-normal">Tài sản / Nội dung</th><th>Loại tài sản</th><th>Người quản lý</th><th className="text-right">Số tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 [&_td]:p-3">
              {filtered.map(row => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap tabular-nums">{formatDisplayDate(row.date)}</td>
                  <td className="min-w-[150px]"><Content row={row} /></td>
                  <td><AssetBadge asset={row.asset} /></td>
                  <td><Owner member={row.member} /></td>
                  <td className="whitespace-nowrap text-right font-semibold tabular-nums text-slate-950">{money(row.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
