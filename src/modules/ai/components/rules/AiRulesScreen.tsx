import type { AiRulesPageView } from "@/modules/ai/schemas";

/** "Ustawienia › Zasady AI" (F12, mockup A): the menu of areas, the fields, the save bar, the fixed rules and the history. */
export default function AiRulesScreen({ view }: { view: AiRulesPageView }) {
  return <h1 className="text-2xl font-medium">Zasady AI: {view.name}</h1>;
}
