import { getReturnsStatusCounts } from "@/modules/stats/server/queries";
import type { Actor } from "@/server/auth/permissions";
import ReturnsWidget from "./ReturnsWidget";

export default async function ReturnsSection({ actor }: { actor: Actor }) {
  const returns = await getReturnsStatusCounts(actor);
  return (
    <ReturnsWidget
      className="h-full md:col-span-2 xl:col-span-2"
      buckets={returns.buckets}
      error={returns.error}
      allegroFailed={returns.allegroFailed}
    />
  );
}
