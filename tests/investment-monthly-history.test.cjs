const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

function load(name, dependencies = {}) {
  const exports = {};
  const file = resolve(__dirname, "../lib", name + ".ts");
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  runInNewContext(outputText, { exports, require: (key) => dependencies[key] }, { filename: file });
  return exports;
}

const { buildInvestmentMonthlyHistory, savingMaturityDate } = load("investment-monthly-history", {
  "./investment-value": load("investment-value"),
  "./month-end-prices": load("month-end-prices", { "./gold-pricing": load("gold-pricing") }),
});
const investment = (id, type, date, purchasePrice, fields = {}) => ({
  id, type, name: type, date, quantity: 1, purchasePrice, currentPrice: purchasePrice, ...fields,
});

test("saved deposits reconcile with the live overview without changing closed months", () => {
  const rows = [
    investment(1, "SAVING", "2027-01-05", 200_000_000, { sourceType: "saving", interestRate: 9.1, term: "14" }),
    investment(2, "SAVING", "2026-09-06", 50_000_000, { sourceType: "saving", interestRate: 9.4, term: "12" }),
    investment(3, "SAVING", "2026-07-05", 200_000_000, { sourceType: "overdraft", interestRate: 8.9, term: "6" }),
    investment(4, "SAVING", "2026-07-04", 50_000_000, { sourceType: "overdraft", interestRate: 8.9, term: "12" }),
    investment(5, "CAKE_BONUS", "2026-12-08", 0, { currentPrice: 2_220_000 }),
    investment(6, "OVERDRAFT_REPAY", "2026-12-08", 5_415_933),
  ];
  const live = buildInvestmentMonthlyHistory(rows, "2027-01-02", {}, "portfolio");
  assert.equal(live.at(-2).assets, 46_804_067);
  assert.equal(live.at(-1).capital, 250_000_000);
  assert.equal(live.at(-1).assets, 246_804_067);
  assert.equal(buildInvestmentMonthlyHistory(rows, "2027-01-05", {}, "portfolio").at(-1).assets, 246_804_067);
  assert.equal(buildInvestmentMonthlyHistory(rows, "2027-01-02").at(-1).assets, 46_804_067);

  const React = require("react");
  const file = resolve(__dirname, "../app/(dashboard)/components/savings-panel.tsx");
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  });
  const dependencies = {
    "@/lib/display-date": load("display-date"),
    "@/lib/investment-value": load("investment-value"),
    "@/lib/investment-monthly-history": { savingMaturityDate },
    "./icons": { Icon: () => null },
  };
  const panel = {};
  runInNewContext(outputText, { exports: panel, require: key => dependencies[key] ?? require(key) });
  const render = (items, incomeOnly = false) => require("react-dom/server").renderToStaticMarkup(
    React.createElement(panel.SavingsPanel, { items, incomeOnly, today: "2027-01-02" }),
  );
  const summary = render(rows).split("</aside>")[0];
  for (const amount of ["250.000.000", "246.804.067", "39.283.333", "-3.195.933"]) {
    assert.ok(summary.includes(amount), amount);
  }
  const extra = investment(7, "COMMISSION", "2027-01-05", 0, { currentPrice: 500_000 });
  const stock = investment(8, "STOCK", "2027-01-07", 100_000, { currentPrice: 110_000 });
  assert.ok(render([extra], true).split("</strong>")[0].includes("500.000"));
  const overview = buildInvestmentMonthlyHistory([...rows, extra, stock], "2027-01-02", {}, "portfolio");
  assert.equal(overview.at(-1).assets, 247_414_067);
  assert.equal(overview.at(-2).assets, 46_804_067);
});

test("monthly history carries positions forward, observes dated prices and excludes future lots", () => {
  const history = buildInvestmentMonthlyHistory([
    investment(4, "LOAN", "2026-12-31", 50),
    investment(2, "STOCK", "2026-11-20", 100, { name: "MBB", currentPrice: 130 }),
    investment(5, "STOCK", "2027-01-17", 500, { name: "MBB" }),
    investment(1, "STOCK", "2026-11-01", 110, { name: " mbb ", currentPrice: 130 }),
    investment(3, "DEBT", "2026-12-01", 20),
  ], "2027-01-16", {
    "HOSE:MBB": {
      "2026-11": { date: "2026-11-30", price: 90 },
      "2026-12": { date: "2026-12-31", price: 95 },
    },
  });
  assert.equal(history.length, 12);
  assert.deepEqual(Array.from(history.slice(-3), ({ month, capital, assets }) => [month, capital, assets]), [
    ["2026-11", 210, 180],
    ["2026-12", 260, 220],
    ["2027-01", 260, 290],
  ]);
});

test("month-end ring quotes and private gold discount apply even without new purchases", () => {
  const archive = require("../data/month-end-prices.json");
  const rows = [
    investment(1, "GOLD", "2026-01-01", 15_900_000, { name: " tư nhân ", currentPrice: 11_950_000 }),
    investment(2, "GOLD", "2026-01-15", 14_250_000, { name: "Phú Quý", currentPrice: 12_950_000 }),
  ];
  const history = buildInvestmentMonthlyHistory(rows, "2027-01-01", archive);
  assert.equal(history[1].assets, 35_760_000);
  assert.equal(history.at(-2).assets, 24_820_000);
  assert.equal(history.at(-1).assets, 24_900_000);
});

test("a missing close suppresses the total, never using a purchase, stale or future price", () => {
  const rows = [investment(1, "STOCK", "2026-11-01", 100, { name: "MBB", currentPrice: 120 })];
  const history = buildInvestmentMonthlyHistory(rows, "2027-01-01", {
    "HOSE:MBB": { "2026-11": { date: "2026-11-30", price: 90 }, "2026-12": { date: "2027-01-01", price: 110 } },
  });
  assert.equal(history.at(-2).assets, null);
  assert.equal(history.at(-2).capital, 100);
  assert.equal(history.at(-2).missing[0], "MBB");
  assert.equal(history.at(-1).assets, 120);
});

test("projected interest stays out of net assets even after maturity", () => {
  const saving = investment(1, "SAVING", "2024-01-31", 120_000_000, { interestRate: 12, term: "2" });
  assert.equal(savingMaturityDate(saving.date, "1"), "2024-02-29");
  const history = buildInvestmentMonthlyHistory([saving], "2025-01-10");
  assert.equal(history[0].month, "2024-01");
  assert.equal(history[0].assets, 120_000_000);
  assert.ok(history.every((point) => point.assets === 120_000_000));
});

test("only owned deposits and dated net receipts affect the savings contribution", () => {
  const rows = [
    investment(1, "SAVING", "2026-07-04", 50_000_000, { sourceType: "overdraft", interestRate: 8.9, term: "12" }),
    investment(2, "SAVING", "2026-07-05", 200_000_000, { sourceType: "overdraft", interestRate: 8.9, term: "6" }),
    investment(3, "SAVING", "2026-09-06", 50_000_000, { sourceType: "saving", interestRate: 9.4, term: "12" }),
    investment(4, "CAKE_BONUS", "2026-08-25", 0, { currentPrice: 83_000 }),
    investment(5, "OVERDRAFT_REPAY", "2026-09-26", 922_879, { currentPrice: 0 }),
    investment(6, "DEBT_INTEREST", "2026-10-05", 100_000),
  ];
  const history = buildInvestmentMonthlyHistory(rows, "2026-10-05");
  assert.deepEqual(Array.from(history.slice(-4), (point) => [point.capital, point.assets]), [
    [0, 0], [0, 83_000], [50_000_000, 49_160_121], [50_000_000, 49_060_121],
  ]);
});
