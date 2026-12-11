import AllegroSyncPanel from "@/components/adminPanel/offers/AllegroSyncPanel";
import { requirePageUser } from "@/server/auth/guards";

export default async function AllegroSyncPage() {
  await requirePageUser();

  return <AllegroSyncPanel />;
}
