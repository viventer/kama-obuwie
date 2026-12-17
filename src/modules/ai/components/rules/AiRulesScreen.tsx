import type { AiRulesHistoryView, AiRulesPageView } from "@/modules/ai/schemas";
import { AiRulesEditor } from "./AiRulesEditor";
import type { AiRulesPreview } from "./rulesDraft";
import type { RulesHistoryMode } from "./rulesHref";

/** "Ustawienia › Zasady AI" (F12, mockup A): the menu of areas, the fields, the save bar, the fixed rules and the history. */
export default function AiRulesScreen({
  view,
  history,
  historyError,
  historyMode,
  preview,
}: {
  view: AiRulesPageView;
  history: AiRulesHistoryView | null;
  historyError: string | null;
  historyMode: RulesHistoryMode;
  /** Set only by the dev page. Production leaves it out. */
  preview?: AiRulesPreview;
}) {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="mb-1 text-sm text-muted-foreground">Ustawienia</p>
        <h1 className="text-2xl leading-8 font-medium">Zasady AI</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Zasady stylu, których AI używa w propozycjach. Zapis działa od
          następnego generowania, bez wdrożenia. Reguły stałe zmienia agent.
        </p>
      </header>
      <AiRulesEditor
        view={view}
        history={history}
        historyError={historyError}
        historyMode={historyMode}
        preview={preview}
      />
    </div>
  );
}
