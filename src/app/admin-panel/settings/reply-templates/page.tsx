import ReplyTemplatesScreen from "@/modules/customer-service/components/settings/ReplyTemplatesScreen";
import { getReplyTemplates } from "@/modules/customer-service/server/queries";
import { requirePageUser } from "@/server/auth/guards";

export async function generateMetadata() {
  return { title: "Szablony odpowiedzi" };
}

/** "Ustawienia › Szablony odpowiedzi" (F10): the templates with their variants, statistics and the editor. */
export default async function ReplyTemplatesPage() {
  const actor = await requirePageUser();
  const templates = await getReplyTemplates(actor);
  return <ReplyTemplatesScreen templates={templates} now={Date.now()} />;
}
