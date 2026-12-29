import { ResponsiveGrowthDashboard } from "../components/growth-mobile-dashboard";
import { requirePageAccess } from "@/lib/auth";
import { defaultMemberForAccount } from "@/lib/default-member";

export default async function CalendarPage() {
  const user = await requirePageAccess("calendar");
  const defaultMember = defaultMemberForAccount(
    { email: user.email, name: user.name, role: user.role },
    "CK",
  );

  return <ResponsiveGrowthDashboard defaultMember={defaultMember} />;
}
