import { notFound } from "next/navigation";
import SubpageHeading from "@/components/admin/SubpageHeading";
import { publicEnv } from "@/lib/public-env";
import { requirePageUser } from "@/server/auth/guards";

/** The test task and every state of the AI bar. Does not exist in production. */
export default async function AiDemoPage() {
  await requirePageUser();
  if (publicEnv.nodeEnv === "production") notFound();
  return <SubpageHeading text="Propozycje AI" />;
}
