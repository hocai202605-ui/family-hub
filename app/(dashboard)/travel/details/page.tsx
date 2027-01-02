import { requirePageAccess } from "@/lib/auth";
import { TravelTripsDashboard } from "../../components/travel-trips-dashboard";

export default async function TravelDetailsPage() {
  await requirePageAccess("travel.details");
  return <TravelTripsDashboard />;
}
