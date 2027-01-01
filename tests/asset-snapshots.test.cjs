const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

// Execute the actual TypeScript without adding a runtime dependency or a DB.
function load(file, overrides = {}, globals = {}, cache = new Map()) {
  const absolute = path.resolve(__dirname, "..", file);
  if (cache.has(absolute)) return cache.get(absolute);
  const exports = {};
  cache.set(absolute, exports);
  const code = ts.transpileModule(fs.readFileSync(absolute, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, {
    exports, Buffer, Date, Error, process, console,
    require(name) {
      if (Object.hasOwn(overrides, name)) return overrides[name];
      if (name.startsWith("@/")) return load(`${name.slice(2)}.ts`, overrides, globals, cache);
      return require(name);
    },
    ...globals,
  }, { filename: absolute });
  return exports;
}

const utils = load("app/api/investments/snapshots/snapshot-utils.ts");
const value = load("lib/investment-value.ts").assetPresentValue;
const { assetInvestmentCost, assetInvestmentPnl } = load("lib/investment-value.ts");
const asset = (type, extra = {}) => ({ type, quantity: 2, purchasePrice: 100, currentPrice: 120, ...extra });

test("today compares with day 1 of the previous month and keeps the current month snapshot separate", () => {
  const snapshots = utils.toSnapshotHistory([
    { month: "2026-12", totalAssets: 80n, investmentCount: 1, capturedAt: new Date("2026-12-01T00:00:00Z") },
    { month: "2027-01", totalAssets: 90n, investmentCount: 1, capturedAt: new Date("2027-01-01T00:00:00Z") },
  ]);
  const { points, baselineDate } = utils.assetHistoryPoints(snapshots, "2027-01-01", 100);
  assert.equal(baselineDate, "2026-12-01");
  assert.equal(points[1].date, points[2].date);
  assert.notEqual(points[1].id, points[2].id);
  assert.equal(points[2].comparisonDate, baselineDate);
  assert.equal(points[2].change, 20);
  assert.equal(points[2].changePercent, 25);
  assert.equal(points[2].capturedAt, null);
});

test("today is shown without inventing a baseline when the previous month is missing", () => {
  const snapshots = utils.toSnapshotHistory([
    { month: "2026-10", totalAssets: 80n, investmentCount: 1, capturedAt: new Date("2026-10-01T00:00:00Z") },
  ]);
  const withGap = utils.assetHistoryPoints(snapshots, "2026-12-29", 100);
  assert.equal(withGap.baselineDate, "2026-11-01");
  assert.equal(withGap.points.at(-1).change, null);
  assert.equal(withGap.points.at(-1).comparisonDate, null);
  assert.equal(utils.assetHistoryPoints([], "2026-12-29", 100).points[0].id, "today");
  assert.equal(utils.assetHistoryPoints([], "2026-12-29", null).points.length, 0);
});

test("savings PnL includes recorded cash flows and excludes projected interest", () => {
  for (const type of ["OVERDRAFT_REPAY", "DEBT_INTEREST"]) {
    const item = asset(type, { currentPrice: 0 });
    assert.equal(assetInvestmentCost(item), 0);
    assert.equal(assetInvestmentPnl(item), -200);
  }
  assert.equal(assetInvestmentPnl(asset("STOCK")), 40);
  assert.equal(assetInvestmentPnl(asset("STOCK", { currentPrice: 0 })), 0);
  assert.equal(assetInvestmentPnl(asset("SAVING", { interestRate: 12, term: "6" })), 0);
  assert.equal(assetInvestmentPnl(asset("CAKE_BONUS", { purchasePrice: 0, currentPrice: 100 })), 200);
  assert.equal(value(asset("OVERDRAFT_REPAY", { currentPrice: 0 })), -200);
});

test("snapshot date follows Vietnam, including month and year boundaries", () => {
  assert.equal(utils.snapshotMonth(new Date("2026-11-30T16:59:59Z")), null);
  assert.equal(utils.snapshotMonth(new Date("2026-11-30T17:00:00Z")), "2026-12");
  assert.equal(utils.snapshotMonth(new Date("2026-12-01T16:59:59Z")), "2026-12");
  assert.equal(utils.snapshotMonth(new Date("2026-12-01T17:00:00Z")), null);
  assert.equal(utils.snapshotMonth(new Date("2026-12-31T17:00:00Z")), "2027-01");
});

test("history and live total share the existing valuation rules", () => {
  assert.equal(value(asset("GOLD")), 240);
  assert.equal(value(asset("STOCK", { currentPrice: 0 })), 200);
  assert.equal(value(asset("DEBT")), -240);
  assert.equal(value(asset("DEBT_INTEREST")), -200);
  assert.equal(value(asset("SAVING", { interestRate: 12, term: "6" })), 200);
  assert.equal(value(asset("SAVING", { sourceType: "overdraft" })), 0);
  for (const type of ["OTHER", "REAL_ESTATE", "COMMISSION"]) {
    assert.equal(value(asset(type)), 40);
  }
  assert.equal(utils.snapshotTotal([asset("GOLD"), asset("DEBT"), asset("DEBT_INTEREST")]), -200n);
  assert.equal(utils.snapshotTotal([asset("GOLD", { quantity: 0.5, currentPrice: 101 })]), 51n);
  assert.throws(() => utils.snapshotTotal([asset("GOLD", { currentPrice: Infinity })]));
});

test("changes handle gains, losses, zero, negative totals and missing months", () => {
  const rows = [100n, 120n, 90n, 0n, -10n, 0n].map((totalAssets, index) => ({
    month: `2026-${String(index + 1).padStart(2, "0")}`,
    totalAssets, investmentCount: 1, capturedAt: new Date("2026-01-01T00:00:00Z"),
  }));
  const history = utils.toSnapshotHistory(rows);
  assert.equal(history[0].change, null);
  assert.equal(history[1].change, 20);
  assert.equal(history[1].changePercent, 20);
  assert.equal(history[2].changePercent, -25);
  assert.equal(history[4].changePercent, null);
  assert.equal(history[5].changePercent, 100);
  const gap = utils.toSnapshotHistory([rows[0], rows[2]]);
  assert.equal(gap[1].previousMonth, "2026-01");
  assert.equal(gap[1].change, -10);
});

function database() {
  const saved = new Map();
  let investments = [asset("GOLD")];
  let reads = 0;
  let cutoff;
  const tx = {
    monthlyAssetSnapshot: {
      findUnique: async ({ where }) => saved.get(where.month) || null,
      createMany: async ({ data, skipDuplicates }) => {
        assert.equal(skipDuplicates, true);
        const row = data[0];
        if (saved.has(row.month)) return { count: 0 };
        saved.set(row.month, row);
        return { count: 1 };
      },
    },
    investment: { findMany: async ({ where }) => { reads++; cutoff = where.date.lte; return investments; } },
  };
  return { saved, get reads() { return reads; }, get cutoff() { return cutoff; },
    change: (rows) => { investments = rows; }, prisma: { $transaction: (fn) => fn(tx) } };
}

test("capture persists one immutable month even after edits and concurrent delivery", async () => {
  const db = database();
  const { captureMonthlyAssetSnapshot: capture } = load("lib/asset-snapshots.ts", { "@/lib/prisma": { prisma: db.prisma } });
  const now = new Date("2026-12-01T00:00:00Z");
  await Promise.all([capture(now), capture(now)]);
  assert.equal(db.saved.size, 1);
  assert.equal(db.saved.get("2026-12").totalAssets, 240n);
  assert.equal(db.cutoff.toISOString(), "2026-12-01T00:00:00.000Z");
  db.change([asset("GOLD", { currentPrice: 200 })]);
  assert.equal((await capture(now)).status, "exists");
  assert.equal(db.saved.get("2026-12").totalAssets, 240n);
  await capture(new Date("2027-01-01T00:00:00Z"));
  assert.equal(db.saved.get("2027-01").totalAssets, 400n);
});

test("off-date calls skip DB work and never backfill historical months", async () => {
  const db = database();
  const { captureMonthlyAssetSnapshot: capture } = load("lib/asset-snapshots.ts", { "@/lib/prisma": { prisma: db.prisma } });
  assert.equal((await capture(new Date("2026-12-02T00:00:00Z"))).status, "skipped");
  assert.equal(db.saved.size, 0);
  assert.equal(db.reads, 0);
});

test("cron auth fails closed and cannot grant ordinary API access", async () => {
  let dbReads = 0;
  const environment = { env: {} };
  const auth = load("lib/auth.ts", { "@/lib/prisma": { prisma: { user: { findUnique: () => { dbReads++; throw Error("Unexpected DB access"); } } } } }, { process: environment });
  const request = (token) => ({ headers: new Headers(token ? { authorization: token } : {}), cookies: { get: () => undefined } });
  assert.equal((await auth.requireApiAccess(request(), "investments", { cronOnly: true })).response.status, 503);
  environment.env.CRON_SECRET = "test-secret";
  assert.equal((await auth.requireApiAccess(request(), "investments", { cronOnly: true })).response.status, 401);
  assert.equal((await auth.requireApiAccess(request("Bearer wrong"), "investments", { cronOnly: true })).response.status, 401);
  assert.equal((await auth.requireApiAccess(request("Bearer test-secret"), "investments", { cronOnly: true })).cron, true);
  assert.equal((await auth.requireApiAccess(request("Bearer test-secret"), "investments")).response.status, 401);
  assert.equal(dbReads, 0);
});
