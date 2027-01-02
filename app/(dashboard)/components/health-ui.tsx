import { colors, type HealthData, type Medical, type Sport } from "@/lib/health";

export const panel = "min-w-0 rounded-2xl border border-[#EFE8D8] bg-white p-3 shadow-sm md:p-4";
export const primary = "inline-flex items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60";
export const subtle = "inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-[#EFE8D8] bg-white px-2.5 py-2 text-xs font-semibold hover:bg-amber-50 disabled:opacity-50";
export const strip = "no-scrollbar flex min-w-0 gap-2 overflow-x-auto scroll-smooth pb-1";
export const chip = "shrink-0 whitespace-nowrap rounded-full border border-[#EFE8D8] bg-white px-3 py-2 text-xs font-semibold text-slate-600 aria-pressed:border-teal-700 aria-pressed:bg-teal-700 aria-pressed:text-white";
export const formatDate = (date: string) => date.split("-").reverse().join("/");
export const number = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
export const hours = (n: number) => Math.floor(n / 60) + " giờ " + (n % 60 ? n % 60 + " phút" : "");
export type Editor = { type: "activity"; date: string } | { type: "weight" | "medical" | "profile" | "targets" | "sleep"; date?: string; record?: Medical; kind?: Medical["kind"]; };
export type Open = (editor: Editor) => void;
export type Save = (body: Record<string, unknown>, remove?: boolean) => void;
export type PanelProps = { filter: string; select: (value: string) => void; data: HealthData; open: Open; save: Save; busy: boolean };

export function Dot({ sport }: { sport: Sport }) {
  return <span className="inline-block size-2 shrink-0 rounded-full" style={{ backgroundColor: colors[sport] }} />;
}

export function Progress({ value, color = "#14B8A6" }: { value: number; color?: string }) {
  return <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
    <div className="h-full rounded-full transition-all" style={{ width: Math.min(value, 100) + "%", backgroundColor: color }} />
  </div>;
}

export function Filters({ options, value, select }: { options: readonly string[]; value: string; select: (v: string) => void }) {
  return <div className={strip}>
    {["Tất cả", ...options].map(label => <button key={label} className={chip} aria-pressed={value === label} onClick={() => select(label)}>{label}</button>)}
  </div>;
}

export async function loadHealth(member: string, month: string, signal?: AbortSignal): Promise<HealthData> {
  const response = await fetch("/api/health?member=" + member + "&month=" + month, { cache: "no-store", signal });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Không tải được dữ liệu.");
  return body;
}
