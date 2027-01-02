const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { runInNewContext } = require("node:vm");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

function load(file, dependencies = {}) {
  const exports = {};
  const path = resolve(__dirname, "..", file);
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  });
  runInNewContext(outputText, { exports, require: key => dependencies[key] ?? require(key) }, { filename: path });
  return exports;
}

const lunar = load("lib/lunar-date.ts");
const calendar = load("lib/vietnam-holidays.ts", { "./lunar-date": lunar });

test("2027 family calendar has exactly the requested 18 read-only holidays", () => {
  const rows = calendar.getVietnamHolidays(2027);
  assert.deepEqual(Array.from(rows, row => row.date.slice(5) + " " + row.lunar), [
    "01-01 24/11", "02-05 29/12", "02-06 01/01", "02-07 02/01", "02-08 03/01",
    "02-20 15/01", "03-08 01/02", "04-16 10/03", "04-30 24/03", "05-01 25/03",
    "06-01 27/04", "06-09 05/05", "08-16 15/07", "09-02 02/08", "09-15 15/08",
    "10-20 20/09", "11-20 22/10", "12-24 27/11",
  ]);
  assert.ok(rows.every(row => row.isHoliday && row.isSystem));
  assert.equal(new Set(rows.map(row => row.id)).size, 18);
  assert.equal(rows[2].text, "Mùng 1 Tết Nguyên Đán (Đinh Mùi)");
  assert.equal(rows.filter(row => row.category.label === "Nghỉ lễ").length, 8);
  assert.equal(rows.filter(row => row.category.label === "Giỗ chạp / Lễ tết").length, 5);
  assert.equal(rows.filter(row => row.category.label === "Kỷ niệm").length, 3);
  assert.equal(rows.filter(row => row.category.label === "Khác").length, 2);
});

test("other years follow the lunar calendar without changing monthly holiday data", () => {
  assert.equal(calendar.calendarDates(2028).length, 366);
  assert.ok(calendar.calendarDates(2025).some(row => row.lunar.leap));
  for (const year of [2025, 2026, 2027, 2028]) {
    const holidays = calendar.getVietnamHolidays(String(year));
    assert.equal(holidays.length, 18);
    const tet = holidays.find(row => row.lunar === "01/01");
    const eve = holidays.find(row => row.text.startsWith("Giao thừa"));
    assert.equal(Date.parse(tet.date) - Date.parse(eve.date), 86400000);
  }
  assert.equal(calendar.holidaysOnDate("2027-02-14")[0].name, "Valentine");
});

test("only family entries affect KPI counts and can open an editor on shared dates", () => {
  const { YearlyEventsPanel } = load("app/(dashboard)/components/yearly-events-panel.tsx", {
    "@/lib/growth-api": {},
    "@/lib/vietnam-date": { vietnamToday: () => "2027-01-02" },
    "@/lib/calendar-month": load("lib/calendar-month.ts", { "@/lib/lunar-date": lunar }),
    "@/lib/display-date": load("lib/display-date.ts"),
    "@/lib/vietnam-holidays": calendar,
    "@/lib/lunar-date": lunar,
    "./icons": { Icon: () => null },
    "./date-field": { DateField: () => null },
  });
  const category = { id: "memorial", label: "Giỗ chạp / Lễ tết", color: "#9333EA", isSystem: true };
  const events = ["01-01", "01-02", "01-10", "02-06"].map((md, i) => ({
    id: String(i), date: "2027-" + md, text: "Gia đình " + i, category, categoryId: category.id,
  }));
  const html = renderToStaticMarkup(React.createElement(YearlyEventsPanel, {
    year: "2027", availableYears: ["2027"], categories: [category], events, loadError: null, isLoading: false,
  }));
  assert.deepEqual(Array.from(html.matchAll(/<dd[^>]*>(\d+)/g), match => Number(match[1])), [4, 1, 1, 2]);
  assert.match(html, /18 ngày lễ VN/);
  assert.equal((html.match(/<li>/g) ?? []).length, 22);
  assert.equal((html.match(/<li><button/g) ?? []).length, 4);
  assert.equal((html.match(/data-event-day=/g) ?? []).length, 365);
  assert.match(html, /06\/02\/2027 · Gia đình 3 .*Mùng 1 Tết Nguyên Đán/);
});
