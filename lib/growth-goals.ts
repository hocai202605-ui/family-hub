export const categories = ["Sự nghiệp", "Sức khỏe", "Tài chính", "Gia đình", "Học tập", "Khác"] as const;
export type GrowthGoal = {
  id: string;
  year: string;
  quarter: number | null;
  member: "CK" | "VK" | "GIA_DINH";
  category: typeof categories[number];
  title: string;
  progress: number;
  deadline: string;
  note: string;
};

export function goalStats(goals: GrowthGoal[]) {
  const total = goals.length;
  const done = goals.filter(goal => goal.progress === 100).length;
  const progress = total ? Math.round(goals.reduce((sum, goal) => sum + goal.progress, 0) / total) : 0;
  return { done, total, progress };
}

export function quarterEnd(year: string, quarter: number | null) {
  return year + ["-03-31", "-06-30", "-09-30", "-12-31"][(quarter ?? 4) - 1];
}
