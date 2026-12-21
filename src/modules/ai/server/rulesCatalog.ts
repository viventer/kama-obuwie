import "server-only";

import type { AiRulesArea } from "@/server/ai/schemas";

/** Names of the areas of "Ustawienia › Zasady AI", in the order of the page (F12 spec §4.2). */
export const AI_RULES_AREA_NAMES: Record<AiRulesArea, string> = {
  parameters: "Parametry",
  titles: "Tytuły",
  descriptions: "Opisy",
  photos: "Zdjęcia",
  replies: "Odpowiedzi",
};

/**
 * What the page calls the tasks with rules: in "Używa: …" of a field and, with the id, in the headings of the fixed
 * rules, e.g. "Tytuły z AI (F3.titles)". A task with rules missing here shows its id.
 */
export const AI_TASK_LABELS: Record<string, string> = {
  "F2.parameters": "Parametry z AI",
  "F3.titles": "Tytuły z AI",
  "F4.sales": "Opis sprzedażowy",
  "F4.advantages": "Zalety",
  "F4.own": "Własna sekcja",
  "F4.rewrite": "Poprawka tekstu",
  "F4.specification": "Specyfikacja",
  "F4.questions": "Pytania do sprzedawcy",
  "F5.thumbnail": "Miniaturka",
  "F5.inUse": "Zdjęcie w użyciu",
  "F5.sameShot": "To samo ujęcie",
  "F5.scenes": "Propozycje scen",
  "F10.reply": "Odpowiedź w wątku",
  "F10.claim": "Wiadomość o uznaniu reklamacji",
};
