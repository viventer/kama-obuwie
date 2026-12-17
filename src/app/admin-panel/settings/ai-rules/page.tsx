import AiRulesScreen from "@/modules/ai/components/rules/AiRulesScreen";
import { rulesHistoryRequest } from "@/modules/ai/components/rules/rulesHref";
import {
  MISSING_VERSION,
  UNEXPECTED,
} from "@/modules/ai/components/rules/rulesText";
import type { AiRulesHistoryView } from "@/modules/ai/schemas";
import { getAiRulesHistory, getAiRulesPage } from "@/modules/ai/server/queries";
import { AiRulesAreaSchema } from "@/server/ai/schemas";
import { requirePageUser } from "@/server/auth/guards";
import { AppError } from "@/server/errors";

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateMetadata() {
  return { title: "Zasady AI" };
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** "Ustawienia › Zasady AI" (F12): one area at a time, `?area=titles`; without it the first area. `?history=1` opens the side panel and `version` compares that version. */
export default async function AiRulesPage(props: Props) {
  const actor = await requirePageUser();
  const params = await props.searchParams;
  const parsed = AiRulesAreaSchema.safeParse(first(params.area));
  const view = await getAiRulesPage(
    actor,
    parsed.success ? parsed.data : undefined,
  );
  const asked = rulesHistoryRequest(
    first(params.history),
    first(params.version),
  );
  let history: AiRulesHistoryView | null = null;
  let historyError: string | null = null;
  if (asked.mode !== "closed") {
    if (asked.invalidVersion) {
      historyError = MISSING_VERSION;
    } else {
      try {
        history = await getAiRulesHistory(actor, view.area, asked.version);
      } catch (error) {
        historyError = error instanceof AppError ? error.message : UNEXPECTED;
      }
    }
  }
  return (
    <AiRulesScreen
      view={view}
      history={history}
      historyError={historyError}
      historyMode={asked.mode}
    />
  );
}
