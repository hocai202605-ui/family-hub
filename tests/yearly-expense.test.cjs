const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");
const xlsx = require("xlsx");

function load(file, dependencies = {}) {
  const exports = {};
  const path = resolve(__dirname, "..", file + ".ts");
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  runInNewContext(outputText, { exports, require: key => dependencies[key] ?? require(key) }, { filename: path });
  return exports;
}

const plan = load("lib/expense-plan");
test("six jars reconcile to the exact annual budget and average uses active months", () => {
  const { allocate, sum, presets, resizePlan, expenseSummary } = plan;
  const limits = allocate(plan.DEFAULT_ANNUAL_BUDGET, presets[0].weights);
  assert.deepEqual(Array.from(limits), [280e6, 200e6, 200e6, 40e6, 40e6, 40e6]);
  for (const weights of [...presets.map(p => p.weights), [0,0,0,0,0,0], [30,35,19,5,5,5], [90,35,20,5,5,5]]) {
    const result = allocate(800000003, weights);
    assert.equal(sum(result), 800000003);
    assert.equal(sum(resizePlan(result, 800000003, 1200000001)), 1200000001);
  }
  const summary = expenseSummary([
    { date: "2027-02-01", amount: 100 }, { date: "2027-02-02", amount: 200 }, { date: "2027-12-01", amount: 500 },
  ]);
  assert.equal(summary.averageExpense, 400);
  assert.equal(summary.monthlyData[1].amount, 300);
  assert.equal(expenseSummary([]).averageExpense, 0);
});

test("xlsx export preserves selected rows, text notes and numeric VND", () => {
  let saved;
  const { exportExpenses } = load("app/(dashboard)/components/expense-export", {
    xlsx: { ...xlsx, writeFile: (book, name) => { saved = { book, name }; } },
  });
  exportExpenses("2027", [["01/03/2027", "Ăn uống", "Vợ", "=2+2", 12345678, "tester"]]);
  assert.equal(saved.name, "Top_khoan_chi_2027.xlsx");
  const bytes = xlsx.write(saved.book, { type: "buffer", bookType: "xlsx" });
  assert.equal(bytes.slice(0, 2).toString(), "PK");
  const sheet = xlsx.read(bytes).Sheets["Khoản chi"];
  assert.equal(sheet["!ref"], "A1:F2");
  assert.equal(sheet.B2.v, "Ăn uống");
  assert.equal(sheet.D2.v, "=2+2");
  assert.equal(sheet.D2.f, undefined);
  assert.equal(sheet.E2.t, "n");
  assert.equal(sheet.E2.v, 12345678);
});

test("annual plans validate access and categories, move assignments and isolate monthly budgets", async () => {
  const budgets = new Map([["2027-01", 20e6]]);
  const owners = new Map([["Food", "NEC"]]);
  let allowed = false;
  let transactions = 0;
  const prisma = {
    $transaction: async operations => { transactions++; operations.forEach(op => op()); },
    monthlyBudget: {
      upsert: ({ create }) => () => budgets.set(create.month, create.amount),
      findMany: ({ where }) => where.month.in.filter(key => budgets.has(key)).map(month => ({ month, amount: budgets.get(month) })),
    },
    expenseJar: {
      count: () => 6,
      update: () => () => {},
      findMany: () => plan.jarOrder.map(id => ({
        id, label: id, limitAmount: 1, categories: owners.get("Food") === id ? [{ categoryId: "Food" }] : [],
      })),
    },
    expenseJarCategory: {
      deleteMany: ({ where }) => () => {
        for (const [key, id] of owners) if (where.OR[0].jarId === id || where.OR[1].categoryId.in.includes(key)) owners.delete(key);
      },
      createMany: ({ data }) => () => data.forEach(row => {
        assert.ok(!owners.has(row.categoryId));
        owners.set(row.categoryId, row.jarId);
      }),
    },
    category: { count: ({ where }) => Number(where.id.in.includes("Food")), findMany: () => [{ id: "Food" }] },
    expense: { groupBy: () => [{ category: "Food", _sum: { amount: 5000 } }] },
    investment: { findMany: () => [] },
  };
  const deps = { "@/lib/prisma": { prisma }, "@/lib/expense-plan": plan };
  const api = load("app/api/jars/route", {
    ...deps,
    "./jar-utils": load("app/api/jars/jar-utils", deps),
    "next/server": { NextResponse: { json: (data, init) => ({ data, status: init?.status ?? 200 }) } },
    "@/app/api/expenses/expense-utils": { yearRange: () => ({}) },
    "@/lib/auth": { requireAnyApiAccess: async () => allowed ? { user: {} } : { response: { status: 403 } } },
    "@/lib/audit": { auditUsername: () => "tester" },
  });
  const get = async year => (await api.GET({ nextUrl: { searchParams: new URLSearchParams({ year }) } })).data;
  const put = async data => api.PUT({ json: async () => data });
  const payload = { year: "2027", budget: 1e9, limits: [300e6,350e6,200e6,50e6,50e6,50e6],
    edit: { id: "FFA", label: "Đầu tư", categoryIds: ["Food"] } };
  assert.equal((await put(payload)).status, 403);
  allowed = true;
  assert.equal((await put({ ...payload, limits: [1] })).status, 400);
  assert.equal((await put({ ...payload, edit: { ...payload.edit, categoryIds: ["Invalid"] } })).status, 400);
  assert.equal(transactions, 0);
  assert.equal((await get("2027")).jars[0].spent, 5000);
  assert.equal((await put(payload)).status, 200);
  assert.equal(transactions, 1);
  const report = await get("2027");
  assert.equal(report.jars[0].spent, 0);
  assert.equal(report.jars[1].spent, 5000);
  assert.equal(report.jars[1].limitAmount, 350e6);
  assert.equal(report.budget, 1e9);
  assert.equal((await get("2026")).budget, 800e6);
  assert.equal(budgets.get("2027-01"), 20e6);
});
