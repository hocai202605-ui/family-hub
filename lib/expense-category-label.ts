export function expenseCategoryLabel(label: string) {
  const trimmed = label.trim().replace(/\s+/g, " ");
  return trimmed.toLocaleLowerCase("vi") === "cafe & ăn vật" ? "Cafe & Ăn vặt" : trimmed;
}

export function expenseCategoryKey(label: string) {
  return expenseCategoryLabel(label).toLocaleLowerCase("vi");
}

export function expenseCategoryMatches(filter: string, label: string) {
  return filter === "all" || expenseCategoryKey(label) === filter;
}
