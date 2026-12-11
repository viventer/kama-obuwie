import { getSalesDaily } from "../../server/dashboard";
import SalesStatsWidget from "./SalesStatsWidget";

export default async function SalesStatsSection() {
  const sales = await getSalesDaily(30);
  return <SalesStatsWidget today={sales.today} points={sales.points} />;
}
