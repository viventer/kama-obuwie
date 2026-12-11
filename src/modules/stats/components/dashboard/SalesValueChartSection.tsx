import { getSalesDaily } from "@/modules/stats/server/queries";
import SalesValueChartWidget from "./SalesValueChartWidget";

export default async function SalesValueChartSection() {
  const sales = await getSalesDaily(30);
  return (
    <SalesValueChartWidget
      className="xl:h-full"
      today={sales.today}
      points={sales.points}
    />
  );
}
