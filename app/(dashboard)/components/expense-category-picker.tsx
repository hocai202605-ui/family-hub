"use client";

import { useEffect, useRef, useState } from "react";
import {
  Baby, Beer, Car, Coffee, Dumbbell, Fuel, Gamepad2, Gift, GraduationCap,
  HeartPulse, Home, Package, Pencil, ShoppingBag, Smartphone, Sparkles,
  Utensils, Wifi, Zap, type LucideIcon,
} from "lucide-react";
import { expenseCategoryKey } from "@/lib/expense-category-label";

type Category = { id: string; label: string };
type Style = { label: string; icon: LucideIcon; color: string; aliases?: string[] };
const groups: { title: string; items: Style[] }[] = [
  { title: "Thiết yếu", items: [
    { label: "Ăn uống", icon: Utensils, color: "#047857" },
    { label: "Cafe & Ăn vặt", icon: Coffee, color: "#a16207", aliases: ["Cà phê & Ăn vặt"] },
    { label: "Đồ dùng", icon: ShoppingBag, color: "#4f46e5", aliases: ["Đồ dùng sinh hoạt"] },
    { label: "Nhà ở", icon: Home, color: "#c2410c" },
    { label: "Điện & Nước", icon: Zap, color: "#0369a1", aliases: ["Điện nước"] },
    { label: "Internet", icon: Wifi, color: "#4338ca" },
    { label: "Mạng/3G", icon: Smartphone, color: "#0e7490" },
    { label: "Di chuyển", icon: Car, color: "#b45309" },
    { label: "Xăng/Xe", icon: Fuel, color: "#b45309", aliases: ["Xăng/Bảo dưỡng xe"] },
  ] },
  { title: "Gia đình & Cá nhân", items: [
    { label: "Em bé", icon: Baby, color: "#0f766e" },
    { label: "Sức khỏe", icon: HeartPulse, color: "#be123c" },
    { label: "Học tập", icon: GraduationCap, color: "#4d7c0f" },
    { label: "Làm đẹp", icon: Sparkles, color: "#be185d" },
  ] },
  { title: "Giải trí & MQH", items: [
    { label: "Giải trí", icon: Gamepad2, color: "#7c3aed" },
    { label: "Thể thao", icon: Dumbbell, color: "#0369a1" },
    { label: "Nhậu", icon: Beer, color: "#a16207" },
    { label: "Hiếu hỉ & MQH", icon: Gift, color: "#1d4ed8", aliases: ["Hiếu hỷ & MQH"] },
  ] },
  { title: "Khác", items: [{ label: "Khác", icon: Package, color: "#475569" }] },
];

const styleKey = (label: string) => expenseCategoryKey(label).replace(/\s*([/&])\s*/g, "$1");
const styles = new Map<string, Style & { group: number; order: number }>();
groups.forEach((group, index) => group.items.forEach((item, order) => {
  for (const name of [item.label, ...(item.aliases ?? [])]) {
    styles.set(styleKey(name), { ...item, group: index, order });
  }
}));

function presentation(label: string) {
  return styles.get(styleKey(label)) ?? {
    group: groups.length - 1, order: 1, label,
    icon: styleKey(label) === "mua sắm" ? ShoppingBag : Package, color: "#475569",
  };
}

export function ExpenseCategoryIcon({ label, className }: { label: string; className: string }) {
  const Glyph = presentation(label).icon;
  return <Glyph aria-hidden className={className} />;
}

export function ExpenseCategoryPicker({ categories, selected, onSelect, onManage }: {
  categories: Category[];
  selected: Category;
  onSelect: (category: string) => void;
  onManage?: () => void;
}) {
  const [flat, setFlat] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const current = presentation(selected.label);
  const options = categories.map(category => ({ ...category, style: presentation(category.label) }))
    .sort((a, b) => a.style.group - b.style.group || a.style.order - b.style.order);

  useEffect(() => {
    const container = scroll.current;
    const active = container?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!container || !active) return;
    const top = active.getBoundingClientRect().top - container.getBoundingClientRect().top;
    if (top < 0 || top + active.offsetHeight > container.clientHeight) {
      container.scrollTop += top - (container.clientHeight - active.offsetHeight) / 2;
    }
  }, [flat, selected.id]);

  const sections = flat ? [{ title: "", items: options }] : groups.map((group, index) => ({
    title: group.title, items: options.filter(option => option.style.group === index),
  }));

  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-slate-700">
          <span className="shrink-0">Danh mục</span>
          <span aria-live="polite" title={selected.label}
            className="inline-flex min-w-0 max-w-[130px] items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold"
            style={{ color: current.color, backgroundColor: current.color + "14" }}>
            <current.icon aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">{current.label}</span>
          </span>
        </div>
        <div className="flex shrink-0 rounded-lg bg-slate-100 p-0.5" role="group" aria-label="Bố cục danh mục">
          {["Gom nhóm", "Lưới phẳng"].map((label, i) => (
            <button type="button" key={label} aria-pressed={flat === Boolean(i)} onClick={() => setFlat(Boolean(i))}
              className="rounded-md px-1.5 py-1.5 text-[11px] font-semibold text-slate-500 aria-pressed:bg-white aria-pressed:text-slate-900 aria-pressed:shadow-sm md:px-2">
              {label}
            </button>
          ))}
        </div>
      </div>
      <div ref={scroll} role="radiogroup" aria-label="Danh mục"
        className="max-h-[260px] space-y-3 overflow-y-auto scroll-smooth pr-1 [scrollbar-width:thin] motion-reduce:scroll-auto md:max-h-[320px]">
        {sections.map(({ title, items }, i) => {
          const manage = onManage && i === sections.length - 1;
          if (!items.length && !manage) return null;
          return (
            <div key={title}>
              {title && <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{title}</h3>}
              <div className="grid grid-cols-3 gap-1.5 md:grid-cols-4 md:gap-2">
                {items.map(({ id, label, style }) => {
                  const checked = selected.id === id;
                  return (
                    <button key={id} title={label} type="button" role="radio" aria-checked={checked}
                      onClick={() => { if (!checked) onSelect(id); }}
                      className="flex min-h-[42px] min-w-0 items-center justify-center gap-1 rounded-lg border px-1 py-1 text-xs font-medium leading-4 transition-colors hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
                      style={{
                        color: style.color,
                        backgroundColor: style.color + (checked ? "1c" : "09"),
                        borderColor: style.color + (checked ? "ff" : "30"),
                        boxShadow: checked ? "inset 0 0 0 1px currentColor" : undefined,
                      }}>
                      <style.icon className="size-4 shrink-0" aria-hidden />
                      <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{style.label}</span>
                    </button>
                  );
                })}
                {manage && <button type="button" aria-label="Sửa danh mục" onClick={onManage}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-600 hover:bg-slate-50">
                  <Pencil className="size-4" aria-hidden /> Sửa
                </button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
