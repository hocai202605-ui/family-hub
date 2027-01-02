const assert = require("node:assert/strict");
const { test } = require("node:test");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");


function load(file, dependencies = {}) {
  const exports = {};
  const path = resolve(__dirname, "..", file + ".ts");
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  runInNewContext(outputText, { exports, require: key => dependencies[key] ?? require(key) }, { filename: path });
  return exports;
}

const trips = load("lib/travel/trips");
const dates = load("app/api/expenses/expense-utils");
const utils = load("app/api/travel/trips/trip-utils", {
  "@/lib/travel/trips": trips, "../../expenses/expense-utils": dates,
});
const info = {
  title: "Đà Nẵng", start: "2027-02-28", end: "2027-03-03",
  budget: 5000000000, members: ["CK", "Bông"], status: "Sắp đi",
};
const cost = { title: "Vé", amount: 200000, date: "2027-03-01", group: "Di chuyển" };
test("validates trip dates, members, expense limits and strips untrusted sync ids", () => {
  assert.equal(utils.infoSchema.safeParse(info).success, true);
  for (const patch of [{ start: "2027-02-29" }, { end: "2027-02-01" }, { budget: -1 }, { members: ["VK", "VK"] }, { members: [] }]) {
    assert.equal(utils.infoSchema.safeParse({ ...info, ...patch }).success, false);
  }
  const body = { id: "a", revision: 0, change: { type: "cost", cost: { ...cost, expenseId: 12 } } };
  assert.equal(utils.changeSchema.parse(body).change.cost.expenseId, undefined);
  body.change.cost.amount = 2147483648;
  assert.equal(utils.changeSchema.safeParse(body).success, false);
});

test("KPI totals include all statuses and count down by local calendar date", () => {
  const upcoming = { ...info, costs: [cost] };
  const data = trips.tripSummary([{ ...upcoming, start: "2027-01-01" }, upcoming,
    { ...upcoming, status: "Lên kế hoạch" }], "2027-02-10");
  assert.equal(data.remainingDays, 18);
  assert.equal(data.actual, 600000);
  assert.equal(data.budget, 15000000000);
  assert.equal(data.planning, 1);
  assert.equal(trips.tripSummary([upcoming], info.start).remainingDays, 0);
  assert.equal(trips.packing({ checklist: [{ done: true }, { done: false }] }).progress, 50);
});

test("travel permissions, initial trip, version conflict and incremental sync to the correct month", async () => {
  let row;
  const expenses = [];
  const tx = {
    travelTrip: {
      create: async ({ data }) => row = { id: "a", revision: 0, costs: [], journal: "", ...data },
      updateMany: async ({ where }) => {
        if (row.revision !== where.revision) return { count: 0 };
        row.revision++;
        return { count: 1 };
      },
      findUniqueOrThrow: async () => row,
      update: async ({ data }) => row = { ...row, ...data },
    },
    expenseJarCategory: { findMany: async ({ where }) => where.jarId === "PLAY" ? [{ categoryId: "play" }] : [] },
    category: { findMany: async ({ where }) => where.id.in.map(id => ({ id })) },
    expense: { create: async ({ data }) => { expenses.push(data); return { id: expenses.length }; } },
  };
  const api = load("app/api/travel/trips/route", {
    "next/server": { NextResponse: { json: (data, init) => ({ data, status: init?.status ?? 200 }) } },
    "@/lib/auth": {
      requireApiAccess: async (req, key) => {
        assert.equal(key, "travel.details");
        return req.allowed ? { user: req } : { response: { status: 403 } };
      },
      canAccessMenu: (user, key) => key === "expenses.monthly" && user.expense,
    },
    "@/lib/audit": { auditUsername: () => "test" },
    "@/lib/prisma": { prisma: { ...tx, $transaction: async f => f(tx) } },
    "../../expenses/expense-utils": dates, "./trip-utils": utils,
  });
  for (const method of ["GET","POST","PATCH"]) assert.equal((await api[method]({})).status, 403);
  const created = await api.POST({ allowed: true, json: async () => info });
  assert.equal(created.data.days.length, 1);
  assert.equal(created.data.budget, info.budget);
  assert.deepEqual(Object.keys(created.data.checklist[0]), ["text", "done"]);
  const update = (change, revision = row.revision, expense = true) =>
    api.PATCH({ allowed: true, expense, json: async () => ({ id: "a", revision, change }) });
  const sync = { type: "sync", category: "play" };
  await update({ type: "cost", cost });
  assert.equal((await update(sync, 1, false)).status, 403);
  assert.equal((await update(sync)).status, 200);
  assert.equal((await update(sync, 1)).status, 409);
  await update(sync);
  assert.equal(expenses.length, 1);
  assert.equal(expenses[0].date.toISOString(), "2027-03-01T00:00:00.000Z");
  assert.equal(expenses[0].member, "GIA_DINH");
  await update({ type: "cost", cost });
  await update(sync);
  assert.equal(expenses.length, 2);
  assert.equal((await update({ type: "removeCost", index: 0 })).status, 409);
  assert.equal((await update({ ...sync, category: "not-play" })).status, 409);
});
