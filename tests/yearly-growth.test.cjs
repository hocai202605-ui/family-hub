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

const growth = load("lib/growth-goals");
const utils = load("app/api/growth/yearly/goals/goal-utils", { "@/lib/growth-goals": growth });
const goal = {
  year: "2027", quarter: null, member: "VK", title: "Học bơi", category: "Sức khỏe",
  deadline: "2027-10-12", progress: 50, note: "Cuối tuần",
};

test("annual and quarter goals retain details and map to the correct month", () => {
  for (const quarter of [null, 1, 2, 3, 4]) {
    const data = { ...goal, quarter, deadline: growth.quarterEnd(goal.year, quarter), progress: quarter ? 100 : 50 };
    const row = utils.goalRecord(utils.goalSchema.parse(data));
    assert.equal(row.month, ["2027-01", "2027-01", "2027-04", "2027-07", "2027-10"][quarter ?? 0]);
    assert.equal(row.scope, quarter ? "quarter" : "year");
    assert.equal(row.isCompleted, !!quarter);
    assert.deepEqual({ ...utils.readGoal({ ...row, id: "a" }) }, { ...data, id: "a" });
  }
});

test("invalid dates, out-of-period deadlines and non-binary quarterly progress are rejected", () => {
  for (const change of [{ deadline: "2027-02-29" }, { deadline: "2028-01-01" }, { quarter: 1, progress: 0 },
    { quarter: 4 }, { progress: 101 }, { member: "other" }, { title: " " }]) {
    assert.equal(utils.goalSchema.safeParse({ ...goal, ...change }).success, false);
  }
});

test("plan progress includes partial annual progress and checked quarterly goals", () => {
  assert.equal(growth.goalStats([]).progress, 0);
  const q = { ...goal, quarter: 4, progress: 0 };
  assert.equal(growth.goalStats([goal, q]).progress, 25);
  assert.deepEqual({ ...growth.goalStats([goal, { ...q, progress: 100 }]) }, { done: 1, total: 2, progress: 75 });
});

test("report permission, member and scope boundaries apply to goal reads and writes", async () => {
  let filter;
  const api = load("app/api/growth/yearly/goals/route", {
    "next/server": { NextResponse: { json: (data, init) => ({ data, status: init?.status ?? 200 }) } },
    "@/lib/auth": { requireApiAccess: async (req, key) => {
      assert.equal(key, "calendar.yearly");
      return req.allowed ? { user: {} } : { response: { status: 403 } };
    } },
    "@/lib/audit": { auditUsername: () => "test" },
    "@/lib/prisma": { prisma: { growthPlanItem: {
      findMany: async ({ where }) => { filter = where; return []; },
      create: async ({ data }) => ({ id: "a", ...data }),
      updateMany: async ({ where }) => { filter = where; return { count: 1 }; },
      deleteMany: async ({ where }) => { filter = where; return { count: 0 }; },
    } } },
    "./goal-utils": utils,
  });
  for (const method of ["GET", "POST", "PATCH", "DELETE"]) assert.equal((await api[method]({})).status, 403);
  const req = { allowed: true, nextUrl: new URL("https://example.test/?year=2027&member=VK"), json: async () => ({ ...goal, id: "a" }) };
  await api.GET(req);
  assert.equal(filter.member.in.join(","), "VK,GIA_DINH");
  assert.equal(filter.month.gte, "2027-01");
  assert.equal(filter.month.lte, "2027-12");
  assert.equal((await api.POST(req)).data.title, goal.title);
  assert.equal((await api.PATCH(req)).status, 200);
  assert.equal(filter.scope.in.join(","), "year,quarter");
  assert.equal((await api.DELETE(req)).status, 404);
  assert.equal(filter.scope.in.join(","), "year,quarter");
});

test("family events are independent of personal growth menu permissions", () => {
  const menu = load("lib/menu");
  const [events] = menu.filterNavItems("USER", ["calendar.events"]);
  assert.equal(events.href, "/calendar/events");
  assert.equal(events.children, undefined);
  const [parent] = menu.filterNavItems("USER", ["calendar.yearly"]);
  assert.equal(parent.children.length, 1);
  assert.equal(parent.children[0].href, "/personal-growth/yearly");
  assert.equal(menu.menuKeyForPath("/personal-growth"), "calendar");
  assert.equal(menu.menuKeyForPath("/personal-growth/yearly"), "calendar.yearly");
});
