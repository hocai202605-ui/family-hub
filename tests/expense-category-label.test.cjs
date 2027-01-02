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

test("the picker groups legacy IDs while preserving stored transactions and custom categories", () => {
  const input = [
    { id: "custom", label: "Mục riêng" },
    { id: "old", label: "Giải Trí" },
    { id: "Entertainment", label: " Giải  trí " },
    { id: "fuel", label: "Xăng/ Bảo dưỡng xe" },
    { id: "goods", label: "Đồ dùng sinh hoạt" },
    { id: "Food", label: "Ăn uống" },
    { id: "baby", label: "Em bé" },
  ];
  const { choices, byId } = exportsObject.expenseCategoryOptions(input);
  assert.equal(choices.length, 6);
  assert.equal(byId.old, byId.Entertainment);
  assert.equal(byId.old.label, "Giải trí");
  assert.equal(input[1].label, "Giải Trí");

  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const picker = {};
  const component = ts.transpileModule(fs.readFileSync("app/(dashboard)/components/expense-category-picker.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  });
  vm.runInNewContext(component.outputText, {
    exports: picker, require: key => key === "@/lib/expense-category-label" ? exportsObject : require(key),
  });
  const render = onManage => renderToStaticMarkup(React.createElement(picker.ExpenseCategoryPicker, {
    categories: choices, selected: byId.Entertainment, onSelect() {}, onManage,
  }));
  const html = render(() => {});
  assert.equal((html.match(/role="radio"/g) ?? []).length, 6);
  assert.equal((html.match(/aria-checked="true"/g) ?? []).length, 1);
  assert.equal((html.match(/<h3/g) ?? []).length, 4);
  assert.match(html, />Đồ dùng</);
  assert.match(html, />Xăng\/Xe</);
  assert.match(html, />Mục riêng</);
  assert.match(html, /Sửa danh mục/);
  assert.doesNotMatch(render(), /Sửa danh mục/);
});
