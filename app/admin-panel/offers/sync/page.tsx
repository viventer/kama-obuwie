import AllegroSyncPanel from "@/components/adminPanel/offers/AllegroSyncPanel";
import { requirePageUser } from "@/server-actions/auth/pageUser";

export default async function AllegroSyncPage() {
  await requirePageUser();

  return <AllegroSyncPanel />;
}
