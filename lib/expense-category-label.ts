export function expenseCategoryLabel(label: string) {
  const trimmed = label.normalize("NFC").trim().replace(/\s+/g, " ");
  switch (trimmed.toLocaleLowerCase("vi")) {
    case "giải trí": return "Giải trí";
    case "cafe & ăn vật":
    case "cafe & ăn vặt": return "Cafe & Ăn vặt";
    default: return trimmed;
  }
}

export function expenseCategoryKey(label: string) {
  return expenseCategoryLabel(label).toLocaleLowerCase("vi");
}

export function expenseCategoryMatches(filter: string, label: string) {
  return filter === "all" || expenseCategoryKey(label) === filter;
}

/** Keep the original IDs addressable when two stored labels share a display name. */
export function expenseCategoryOptions<T extends { id: string; label: string }>(categories: T[]) {
  const byLabel = new Map<string, T>();
  const byId: Record<string, T> = Object.create(null);
  for (const category of categories) {
    const key = expenseCategoryKey(category.label);
    const choice = byLabel.get(key) ?? { ...category, label: expenseCategoryLabel(category.label) };
    byLabel.set(key, choice);
    byId[category.id] = choice;
  }
  return { choices: Array.from(byLabel.values()), byId };
}
