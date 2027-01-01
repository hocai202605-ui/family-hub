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
});
const investment = (id, type, date, purchasePrice, fields = {}) => ({
  id, type, name: type, date, quantity: 1, purchasePrice, currentPrice: purchasePrice, ...fields,
});

test("monthly history carries positions forward, observes dated prices and excludes future lots", () => {
  const history = buildInvestmentMonthlyHistory([
    investment(4, "LOAN", "2026-12-31", 50),
    investment(2, "STOCK", "2026-11-20", 100, { name: "MBB", currentPrice: 130 }),
    investment(5, "STOCK", "2027-01-17", 500, { name: "MBB" }),
    investment(1, "STOCK", "2026-11-01", 110, { name: " mbb ", currentPrice: 130 }),
    investment(3, "DEBT", "2026-12-01", 20),
  ], "2027-01-16");
  assert.equal(history.length, 12);
  assert.deepEqual(Array.from(history.slice(-3), ({ month, capital, assets }) => [month, capital, assets]), [
    ["2026-11", 210, 200],
    ["2026-12", 260, 230],
    ["2027-01", 260, 290],
  ]);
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
