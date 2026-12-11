import { getProductStageCounts } from "../../server/dashboard";
import ProductStagesWidget from "./ProductStagesWidget";

export default async function ProductStagesSection() {
  const stages = await getProductStageCounts();
  return <ProductStagesWidget className="h-full" stages={stages} />;
}
