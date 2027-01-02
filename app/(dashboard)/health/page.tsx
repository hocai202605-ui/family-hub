import { requirePageAccess } from "@/lib/auth";
import { HealthDashboard } from "../components/health-dashboard";

export default async function HealthPage() {
  await requirePageAccess("health");
  return <HealthDashboard />;
}
