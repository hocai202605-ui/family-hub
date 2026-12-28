const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const exportsObject = {};
const code = ts.transpileModule(fs.readFileSync("lib/expense-category-label.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
vm.runInNewContext(code, { exports: exportsObject });
const { expenseCategoryKey, expenseCategoryLabel, expenseCategoryMatches } = exportsObject;

test("category grouping and filtering ignore case and excess whitespace", () => {
  const key = expenseCategoryKey(" Giải  trí ");
  assert.equal(key, expenseCategoryKey("giải Trí"));
  assert.equal(expenseCategoryMatches(key, " GIẢI TRÍ "), true);
  assert.equal(expenseCategoryMatches(key, "Ăn uống"), false);
  assert.equal(expenseCategoryMatches("all", "Ăn uống"), true);
});

test("the legacy cafe typo and corrected name share one display and filter key", () => {
  assert.equal(expenseCategoryLabel(" Cafe & Ăn vật "), "Cafe & Ăn vặt");
  assert.equal(expenseCategoryKey("Cafe & Ăn vật"), expenseCategoryKey("CAFE & ĂN VẶT"));
});
