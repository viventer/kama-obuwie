import { getSalesDaily } from "@/modules/stats/server/queries";
import type { Actor } from "@/server/auth/permissions";
import SalesStatsWidget from "./SalesStatsWidget";

export default async function SalesStatsSection({ actor }: { actor: Actor }) {
  const sales = await getSalesDaily(actor);
  return <SalesStatsWidget today={sales.today} points={sales.points} />;
}
