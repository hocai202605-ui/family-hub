import { utils, writeFile } from "xlsx";

export function expenseWorkbook(rows: [string, string, string, string, number, string][]) {
  const sheet = utils.aoa_to_sheet([
    ["Ngày", "Danh mục", "Người chi", "Ghi chú", "Số tiền (đ)", "Người tạo"], ...rows,
  ]);
  sheet["!cols"] = [15, 24, 15, 52, 20, 24].map(wch => ({ wch }));
  sheet["!autofilter"] = { ref: "A1:F" + (rows.length + 1) };
  rows.forEach((_, i) => { sheet["E" + (i + 2)].z = "#,##0"; });
  const book = utils.book_new();
  utils.book_append_sheet(book, sheet, "Khoản chi");
  return book;
}

export function exportExpenses(year: string, rows: Parameters<typeof expenseWorkbook>[0]) {
  writeFile(expenseWorkbook(rows), "Top_khoan_chi_" + year + ".xlsx", { compression: true });
}
