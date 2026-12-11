import AllegroSyncPanel from "@/modules/offers/components/AllegroSyncPanel";
import { requirePageUser } from "@/server/auth/guards";

export default async function AllegroSyncPage() {
  await requirePageUser();

  return <AllegroSyncPanel />;
}
