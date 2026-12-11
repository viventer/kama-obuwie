import { getProductStageCounts } from "@/modules/stats/server/queries";
import type { Actor } from "@/server/auth/permissions";
import ProductStagesWidget from "./ProductStagesWidget";

export default async function ProductStagesSection({
  actor,
}: {
  actor: Actor;
}) {
  const stages = await getProductStageCounts(actor);
  return <ProductStagesWidget className="h-full" stages={stages} />;
}
