import AllegroConnectForm from "@/components/admin/auth/AllegroConnectForm";
import { getAllegroConnection } from "@/integrations/allegro/auth";
import { requirePageUser } from "@/server/auth/guards";

export default async function AllegroConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requirePageUser();

  return (
    <AllegroConnectForm
      isConnected={(await getAllegroConnection()).AL1}
      isIncorrectAccount={(await searchParams).error === "incorrect_account"}
    />
  );
}
