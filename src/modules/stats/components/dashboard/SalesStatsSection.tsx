import { getSalesDaily } from "@/modules/stats/server/queries";
import SalesStatsWidget from "./SalesStatsWidget";

export default async function SalesStatsSection() {
  const sales = await getSalesDaily(30);
  return <SalesStatsWidget today={sales.today} points={sales.points} />;
}
