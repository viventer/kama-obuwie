import { getSalesDaily } from "@/modules/stats/server/queries";
import type { Actor } from "@/server/auth/permissions";
import SalesValueChartWidget from "./SalesValueChartWidget";

export default async function SalesValueChartSection({
  actor,
}: {
  actor: Actor;
}) {
  const sales = await getSalesDaily(actor);
  return (
    <SalesValueChartWidget
      className="xl:h-full"
      today={sales.today}
      points={sales.points}
    />
  );
}
