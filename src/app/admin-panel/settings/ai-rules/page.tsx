import AiRulesScreen from "@/modules/ai/components/rules/AiRulesScreen";
import { getAiRulesPage } from "@/modules/ai/server/queries";
import { AiRulesAreaSchema } from "@/server/ai/schemas";
import { requirePageUser } from "@/server/auth/guards";

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return { title: "Zasady AI" };
}

/** "Ustawienia › Zasady AI" (F12): one area at a time, `?area=titles`; without it the first area. */
export default async function AiRulesPage(props: Props) {
  const actor = await requirePageUser();
  const { area } = await props.searchParams;
  const parsed = AiRulesAreaSchema.safeParse(area);
  const view = await getAiRulesPage(
    actor,
    parsed.success ? parsed.data : undefined,
  );
  return <AiRulesScreen view={view} />;
}
