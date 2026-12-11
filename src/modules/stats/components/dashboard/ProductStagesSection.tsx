import { getProductStageCounts } from "@/modules/stats/server/queries";
import ProductStagesWidget from "./ProductStagesWidget";

export default async function ProductStagesSection() {
  const stages = await getProductStageCounts();
  return <ProductStagesWidget className="h-full" stages={stages} />;
}
