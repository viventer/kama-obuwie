import SubpageHeading from "@/components/admin/SubpageHeading";
import { requirePageUser } from "@/server/auth/guards";

export default async function CategorySeasonsPage() {
  await requirePageUser();
  return <SubpageHeading text="Sezony kategorii" />;
}
