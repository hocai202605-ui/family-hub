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
  runInNewContext(outputText, { exports, require: key => dependencies[key] }, { filename: file });
  return exports;
}

const { yearlyReport } = load("yearly-investment", { "./investment-value": load("investment-value") });
const item = (type, purchasePrice, fields = {}) => ({
  type, date: "2027-04-03", purchasePrice, quantity: 1, currentPrice: 0, ...fields,
});

test("savings targets include realized flows while new capital includes only personal deposits", () => {
  const report = yearlyReport([
    item("SAVING", 1000000, { interestRate: 10, term: "12", sourceType: "saving" }),
    item("SAVING", 5000000, { sourceType: "overdraft" }),
    item("CAKE_BONUS", 0, { currentPrice: 80000 }),
    item("OVERDRAFT_REPAY", 20000),
    item("DEBT_INTEREST", 10000),
    item("DEBT", 700000),
    item("LOAN", 500000),
  ]);
  assert.equal(report.actual.SAVING, 1050000);
  assert.equal(report.total, 1000000);
  assert.equal(report.months[3].amounts.SAVING, 1000000);
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0].asset, "SAVING");
});

test("averages use funded months and reconcile with integer transaction amounts", () => {
  const report = yearlyReport([
    item("FUND_DCDS", 10000, { quantity: 1199.9339 }),
    item("FUND_ETF_VN30", 475500),
    item("GOLD", 3000001, { date: "2027-12-31" }),
    item("CAKE_BONUS", 10000, { date: "2027-01-01" }),
  ]);
  assert.equal(report.months.length, 12);
  assert.equal(report.months[3].total, 12474839);
  assert.equal(report.total, 15474840);
  assert.equal(report.average, 7737420);
  assert.equal(report.rows.reduce((sum, row) => sum + row.amount, 0), report.total);
  assert.equal(yearlyReport([]).average, 0);
});
