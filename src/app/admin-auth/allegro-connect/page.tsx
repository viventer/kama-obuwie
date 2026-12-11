import { redirect } from "next/navigation";
import AllegroConnectForm from "@/components/admin/auth/AllegroConnectForm";
import { getAllegroConnection } from "@/integrations/allegro/auth";
import { getActor } from "@/server/auth/actor";

export default async function AllegroConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const actor = await getActor();
  if (actor?.kind !== "user") redirect("/admin-auth/login");
  if (actor.role !== "ADMIN") {
    redirect("/admin-auth/allegro-connect/disconnected");
  }

  return (
    <AllegroConnectForm
      isConnected={(await getAllegroConnection()).AL1}
      isIncorrectAccount={(await searchParams).error === "incorrect_account"}
    />
  );
}
