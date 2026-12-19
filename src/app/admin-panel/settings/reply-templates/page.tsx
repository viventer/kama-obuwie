import { requirePageUser } from "@/server/auth/guards";

export async function generateMetadata() {
  return { title: "Szablony odpowiedzi" };
}

/** "Ustawienia › Szablony odpowiedzi" (F10). Not in the menu yet. */
export default async function ReplyTemplatesPage() {
  await requirePageUser();
  return <h1 className="font-medium text-2xl">Szablony odpowiedzi</h1>;
}
