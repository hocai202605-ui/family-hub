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

const health = load("lib/health");
const schemas = load("app/api/health/health-utils", { "@/lib/health": health });
const date = "2027-01-02";
const run = { member: "BONG", type: "activity", date, sports: ["Chạy bộ", "Gym"], runTenths: 23 };

test("one session per sport, one active day per date, exact km, exclude other months", () => {
  const result = health.summarize([run, { ...run, date: "2027-01-03", sports: ["Gym"] },
    { ...run, date: "2027-02-01" }, { date: "2027-01-04", sports: [] }], "2027-01");
  assert.equal(result.total, 3);
  assert.equal(result.km, 2.3);
  assert.equal(result.active.length, 2);
  assert.equal(result.best.sport, "Gym");
  assert.equal(result.best.count, 2);
  assert.equal(health.shiftMonth("2027-01", -1), "2026-12");
  assert.equal(health.shiftMonth("2027-12", 1), "2028-01");
});

test("sleep average counts only logged nights and supports crossing midnight", () => {
  const result = health.summarize([run,
    { ...run, sleepStart: "23:30", sleepEnd: "06:00" },
    { ...run, sleepStart: "22:15", sleepEnd: "05:45" }], "2027-01");
  assert.equal(result.average, 420);
});

test("validate members, dates, unique sports, run distance and water increments", () => {
  for (const member of Object.keys(health.people)) assert.ok(schemas.write.safeParse({ ...run, member }).success);
  for (const patch of [{ date: "2027-02-29" }, { runTenths: 0 }, { runTenths: 2.3 }, { sports: ["Gym"] },
    { sports: ["Chạy bộ", "Chạy bộ"] }, { member: "other" }, { type: "water", delta: 2 }]) {
    assert.equal(schemas.write.safeParse({ ...run, ...patch }).success, false);
  }
  assert.ok(schemas.write.safeParse({ member: "BA", type: "water", delta: -1 }).success);
  assert.ok(schemas.write.safeParse({ member: "BA", type: "sleep", date, sleepStart: "23:00", sleepEnd: "07:00" }).success);
});

test("guards and member filters protect reads, medical edits, activity deletion and water counts", async () => {
  let saved, registered;
  const capture = async params => { saved = params; return { count: 1 }; };
  const api = load("app/api/health/route", {
    "next/server": { NextResponse: { json: (data, init) => ({ data, status: init?.status ?? 200 }) } },
    "@/lib/auth": { requireApiAccess: async (req, key) => {
      assert.equal(key, "health");
      return req.allowed ? { user: {} } : { response: { status: 403 } };
    } },
    "@/lib/audit": { auditUsername: () => "test" },
    "@/lib/prisma": { prisma: {
      $transaction: callback => callback({
        healthProfile: {
          upsert: async () => ({ customHabits: ["Ăn khuya"] }),
          update: async args => { registered = args; },
        },
        healthDay: { upsert: capture },
      }),
      healthDay: { updateMany: capture, upsert: capture },
      healthRecord: { updateMany: capture, deleteMany: capture },
    } },
    "@/lib/health": health, "@/lib/vietnam-date": { vietnamToday: () => date },
    "../growth/growth-utils": { dateFromKey: key => key }, "./health-utils": schemas,
  });
  for (const method of ["GET", "POST", "DELETE"]) assert.equal((await api[method]({})).status, 403);
  const req = body => ({ allowed: true, json: async () => body });
  await api.POST(req(run));
  assert.equal(saved.where.member_date.member, "BONG");
  assert.equal(saved.update.runTenths, 23);
  const habits = ["Ăn khuya", "Bỏ bữa sáng", health.lateSleep].map(name => ({ name, note: "Ghi chú", bedtime: "" }));
  await api.POST(req({ ...run, habits }));
  assert.equal(registered.where.member, "BONG");
  assert.equal(registered.data.customHabits.push.join(","), "Bỏ bữa sáng");
  assert.equal(saved.update.habits[1].note, "Ghi chú");
  await api.DELETE(req(run));
  assert.equal(saved.where.member, "BONG");
  assert.equal(saved.data.sports.length, 0);
  assert.equal(saved.data.runTenths, 0);
  assert.equal(saved.data.habits.length, 0);
  assert.equal(saved.data.weight, undefined);
  assert.equal(saved.data.waterQuarters, undefined);
  await api.POST(req({ member: "BA", type: "water", delta: -1 }));
  assert.equal(saved.where.waterQuarters.gt, 0);
  assert.equal(saved.where.date, date);
  const medical = { type: "medical", id: "a", member: "VK", title: "A", details: "", date, kind: "Đơn thuốc", status: "Định kỳ" };
  for (const method of ["POST", "DELETE"]) {
    await api[method](req(medical));
    assert.deepEqual({ ...saved.where }, { member: "VK", id: "a" });
  }
});


test("habit-only days appear in the journal without adding workouts or running distance", () => {
  const late = { name: health.lateSleep, note: "Đọc sách", bedtime: "00:30" };
  const own = { name: "Ăn khuya", note: "Bánh", bedtime: "" };
  const habitsOnly = { ...run, sports: [], runTenths: 0, habits: [late, own] };
  assert.ok(schemas.write.safeParse(habitsOnly).success);
  assert.equal(schemas.write.safeParse({ ...habitsOnly, habits: [] }).success, false);
  assert.equal(schemas.write.safeParse({ ...habitsOnly, habits: [own, { ...own, name: "  ĂN KHUYA " }] }).success, false);
  assert.equal(schemas.write.safeParse({ ...habitsOnly, habits: [{ ...own, bedtime: "23:00" }] }).success, false);
  const stats = health.summarize([habitsOnly, { ...run, date: "2027-01-03", habits: [late] },
    { ...habitsOnly, date: "2027-02-01" }], "2027-01");
  assert.equal(stats.entries.length, 2);
  assert.equal(stats.flagged.length, 2);
  assert.equal(stats.active.length, 1);
  assert.equal(stats.total, 2);
  assert.equal(stats.km, 2.3);
  assert.equal(stats.habitCounts.get(health.lateSleep), 2);
  assert.equal(stats.habitCounts.get(own.name), 1);
});
