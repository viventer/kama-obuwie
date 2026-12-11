import { getReturnsStatusCounts } from "@/modules/stats/server/queries";
import ReturnsWidget from "./ReturnsWidget";

export default async function ReturnsSection() {
  const returns = await getReturnsStatusCounts();
  return (
    <ReturnsWidget
      className="h-full md:col-span-2 xl:col-span-2"
      buckets={returns.buckets}
      error={returns.error}
    />
  );
}
