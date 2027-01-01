const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, overrides = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { exports, require: (name) => Object.hasOwn(overrides, name) ? overrides[name] : require(name) }, { filename: file });
  return exports;
}

test("market price checks access and validation before database writes and updates only the matching group", async () => {
  const rows = [{ id: 1, type: "STOCK", name: "MBB", currentPrice: 10 }, { id: 2, type: "STOCK", name: " mbb ", currentPrice: 11 }, { id: 3, type: "STOCK", name: "VCB", currentPrice: 12 }, { id: 4, type: "GOLD", name: "MBB", currentPrice: 13 }];
  let writes = 0;
  let permitted = false;
  const prisma = { $transaction: async (fn) => fn({ investment: {
    findMany: async ({ where }) => rows.filter((item) => item.type === where.type),
    updateMany: async ({ where, data }) => { writes++; for (const row of rows) if (where.id.in.includes(row.id) && row.type === where.type) Object.assign(row, data); },
  } }) };
  const pricing = { "@/lib/gold-pricing": load("lib/gold-pricing.ts") };
  const route = load("app/api/investments/market-price/route.ts", {
    ...pricing,
    "next/server": { NextResponse: { json: (body, init) => ({ body, status: init?.status ?? 200 }) } },
    "@/lib/auth": { requireApiAccess: async () => permitted ? { user: { username: "tester" } } : { response: { status: 403 } } },
    "@/lib/audit": { auditUsername: () => "tester" },
    "@/lib/prisma": { prisma },
    "../investment-utils": load("app/api/investments/investment-utils.ts", pricing),
  });
  const request = (payload) => ({ json: async () => payload });
  assert.equal((await route.PATCH(request({}))).status, 403);
  permitted = true;
  assert.equal((await route.PATCH(request({ type: "STOCK", name: "MBB", currentPrice: -1 }))).status, 400);
  assert.equal(writes, 0);
  assert.equal((await route.PATCH(request({ type: "STOCK", name: "missing", currentPrice: 50 }))).status, 404);
  const result = await route.PATCH(request({ type: "STOCK", name: "MBB", currentPrice: 50 }));
  assert.equal(result.status, 200);
  assert.equal(writes, 1);
  assert.deepEqual(rows.map((row) => row.currentPrice), [50, 50, 12, 13]);
  assert.equal(rows[0].updatedBy, "tester");
});
