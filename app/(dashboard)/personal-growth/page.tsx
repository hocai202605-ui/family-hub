import { ResponsiveGrowthDashboard } from "../components/growth-mobile-dashboard";
import { requirePageAccess } from "@/lib/auth";
import { defaultMemberForAccount } from "@/lib/default-member";

export default async function CalendarPage({ searchParams }: { searchParams: { month?: string; member?: string } }) {
  const user = await requirePageAccess("calendar");
  const defaultMember = defaultMemberForAccount(
    { email: user.email, name: user.name, role: user.role },
    "CK",
  );

  const { month, member } = searchParams;
  const initialMonth = typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : undefined;
  const selected = member === "CK" || member === "VK" ? member : defaultMember;
  return <ResponsiveGrowthDashboard key={selected + initialMonth} defaultMember={selected} initialMonth={initialMonth} />;
}
