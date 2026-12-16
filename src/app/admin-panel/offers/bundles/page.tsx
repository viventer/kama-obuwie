import SubpageHeading from "@/components/admin/SubpageHeading";
import { requirePageUser } from "@/server/auth/guards";

export default async function BundlesPage() {
  await requirePageUser();
  return <SubpageHeading text="Zestawy obuwia" />;
}
