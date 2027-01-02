import { solarToLunar, type LunarDate } from "./lunar-date";

export type VietnamHoliday = {
  date: string;
  name: string;
  kind: "solar" | "lunar";
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function dateKey(y: number, m: number, d: number) {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** Fixed solar (dương lịch) public / national days. */
const SOLAR_HOLIDAYS: Array<{ month: number; day: number; name: string }> = [
  { month: 1, day: 1, name: "Tết Dương lịch" },
  { month: 2, day: 14, name: "Valentine" },
  { month: 3, day: 8, name: "Quốc tế Phụ nữ" },
  { month: 4, day: 30, name: "Giải phóng miền Nam" },
  { month: 5, day: 1, name: "Quốc tế Lao động" },
  { month: 6, day: 1, name: "Quốc tế Thiếu nhi" },
  { month: 9, day: 2, name: "Quốc khánh" },
  { month: 10, day: 20, name: "Phụ nữ Việt Nam" },
  { month: 11, day: 20, name: "Nhà giáo Việt Nam" },
  { month: 12, day: 22, name: "Quân đội Nhân dân" },
  { month: 12, day: 24, name: "Giáng sinh (đêm)" },
  { month: 12, day: 25, name: "Giáng sinh" },
];

/** Major lunar (âm lịch) festivals — matched by lunar day/month (non-leap month preferred). */
const LUNAR_HOLIDAYS: Array<{ month: number; day: number; name: string; days?: number }> = [
  { month: 1, day: 1, name: "Tết Nguyên Đán", days: 3 }, // mùng 1–3
  { month: 1, day: 15, name: "Rằm tháng Giêng" },
  { month: 3, day: 10, name: "Giỗ Tổ Hùng Vương" },
  { month: 5, day: 5, name: "Tết Đoan Ngọ" },
  { month: 7, day: 15, name: "Vu Lan / Rằm tháng 7" },
  { month: 8, day: 15, name: "Tết Trung Thu" },
  { month: 12, day: 23, name: "Ông Táo" },
];

/**
 * All Vietnamese holidays falling in a solar month `YYYY-MM`.
 * Lunar festivals are derived via solar→lunar conversion.
 */
export function holidaysInMonth(monthKey: string): VietnamHoliday[] {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return [];

  const result: VietnamHoliday[] = [];
  const daysInMonth = new Date(y, m, 0).getDate();

  for (const h of SOLAR_HOLIDAYS) {
    if (h.month === m) {
      result.push({
        date: dateKey(y, m, h.day),
        name: h.name,
        kind: "solar",
      });
    }
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    const lunar = solarToLunar(d, m, y);
    if (lunar.leap) continue; // skip leap-month festival duplicates for simplicity

    for (const h of LUNAR_HOLIDAYS) {
      if (lunar.month !== h.month) continue;
      const span = h.days ?? 1;
      if (lunar.day >= h.day && lunar.day < h.day + span) {
        const label =
          span > 1 && lunar.day > h.day ? `${h.name} (mùng ${lunar.day})` : h.name;
        result.push({
          date: dateKey(y, m, d),
          name: label,
          kind: "lunar",
        });
      }
    }
  }

  // Sort + de-dupe by date+name
  const seen = new Set<string>();
  return result
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
    .filter((item) => {
      const key = `${item.date}|${item.name}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function holidaysByDateInMonth(monthKey: string): Map<string, VietnamHoliday[]> {
  const map = new Map<string, VietnamHoliday[]>();
  for (const holiday of holidaysInMonth(monthKey)) {
    const list = map.get(holiday.date) ?? [];
    list.push(holiday);
    map.set(holiday.date, list);
  }
  return map;
}

/** Holidays on a single solar date (scans that month). */
export function holidaysOnDate(dateKey: string): VietnamHoliday[] {
  const monthKey = dateKey.slice(0, 7);
  return holidaysByDateInMonth(monthKey).get(dateKey) ?? [];
}

export type FamilyHoliday = {
  readonly isSystem: true;
  readonly isHoliday: true;
  id: string;
  date: string;
  lunar: string;
  text: string;
  categoryId: "day-off" | "memorial" | "birthday" | "other";
  category: { label: string; color: string };
};

const labels = {
  "day-off": "Nghỉ lễ",
  memorial: "Giỗ chạp / Lễ tết",
  birthday: "Kỷ niệm",
  other: "Khác",
};
export function lunarDayLabel(lunar: LunarDate) {
  return pad2(lunar.day) + "/" + pad2(lunar.month) + (lunar.leap ? " nhuận" : "");
}

export function calendarDates(year: number) {
  const dates = [];
  for (let time = Date.UTC(year, 0, 1); time < Date.UTC(year + 1, 0, 1); time += 86400000) {
    const day = new Date(time);
    dates.push({
      date: day.toISOString().slice(0, 10),
      lunar: solarToLunar(day.getUTCDate(), day.getUTCMonth() + 1, year),
    });
  }
  return dates;
}

const solarHolidays: [string, string, FamilyHoliday["categoryId"]][] = [
  ["01-01", "Tết Dương lịch", "day-off"],
  ["03-08", "Quốc tế Phụ nữ", "birthday"],
  ["04-30", "Ngày Giải phóng miền Nam", "day-off"],
  ["05-01", "Ngày Quốc tế Lao động", "day-off"],
  ["06-01", "Quốc tế Thiếu nhi", "birthday"],
  ["09-02", "Ngày Quốc khánh", "day-off"],
  ["10-20", "Ngày Phụ nữ Việt Nam", "birthday"],
  ["11-20", "Ngày Nhà giáo Việt Nam", "other"],
  ["12-24", "Lễ Giáng Sinh (Noel)", "other"],
];

const lunarHolidays: [string, string, FamilyHoliday["categoryId"]][] = [
  ["01/01", "Mùng 1 Tết Nguyên Đán", "day-off"],
  ["02/01", "Mùng 2 Tết Nguyên Đán", "day-off"],
  ["03/01", "Mùng 3 Tết Nguyên Đán", "day-off"],
  ["15/01", "Rằm tháng Giêng (Tết Nguyên Tiêu)", "memorial"],
  ["10/03", "Giỗ Tổ Hùng Vương", "day-off"],
  ["05/05", "Tết Đoan Ngọ", "memorial"],
  ["15/07", "Lễ Vu Lan (Rằm tháng 7)", "memorial"],
  ["15/08", "Tết Trung Thu", "memorial"],
];

// Display-only labels from the family's 2027 holiday list. Personal calendar math stays unchanged.
const holidayLabels: Record<string, string> = { "2027-10-20": "20/09", "2027-11-20": "22/10" };

export function getVietnamHolidays(year: number | string): FamilyHoliday[] {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 1000 || y > 9999) return [];
  const dates = calendarDates(y);
  const holidays: FamilyHoliday[] = [];
  function add(entry: typeof dates[number], text: string, categoryId: FamilyHoliday["categoryId"]) {
    holidays.push({
      id: "vn-" + entry.date + "-" + holidays.length,
      isSystem: true, isHoliday: true, date: entry.date, text,
      lunar: holidayLabels[entry.date] ?? lunarDayLabel(entry.lunar),
      categoryId,
      category: { label: labels[categoryId], color: categoryId === "day-off" ? "#dc2626" : "#ea580c" },
    });
  }
  for (const [md, text, category] of solarHolidays) {
    add(dates.find(d => d.date === y + "-" + md)!, text, category);
  }
  for (const [label, text, category] of lunarHolidays) {
    const index = dates.findIndex(d => d.lunar.year === y && lunarDayLabel(d.lunar) === label);
    if (index < 0) continue;
    if (label === "01/01") add(dates[index - 1], "Giao thừa / Tất niên", "memorial");
    add(dates[index], label === "01/01" && y === 2027 ? text + " (Đinh Mùi)" : text, category);
  }
  return holidays.sort((a, b) => a.date.localeCompare(b.date));
}
