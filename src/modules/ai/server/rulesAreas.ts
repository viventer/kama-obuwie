import "server-only";

import { type AiRulesArea, AiRulesAreaSchema } from "@/server/ai/schemas";
import type { AiRulesField, AiTask } from "@/server/ai/types";
import { AI_RULES_AREA_NAMES, AI_TASK_LABELS } from "./rulesCatalog";
import { knownTasks } from "./tasks";

/** One field of an area with the names of the tasks that use it. */
export type CatalogField = AiRulesField & { key: string; users: string[] };

/** An area of the page as the registry has it: its tasks and their fields, in the order of the registry. */
export type CatalogArea = {
  area: AiRulesArea;
  name: string;
  tasks: AiTask[];
  fields: CatalogField[];
};

/** Areas with at least one task in the registry, in the order of the page. An area without tasks is not shown. */
export function rulesAreas(): CatalogArea[] {
  const tasks = knownTasks();
  return AiRulesAreaSchema.options.flatMap((area) => {
    const ofArea = tasks.filter((task) => task.rules?.area === area);
    if (ofArea.length === 0) return [];
    const fields = new Map<string, CatalogField>();
    for (const task of ofArea)
      for (const [key, field] of Object.entries(task.rules?.fields ?? {})) {
        const known = fields.get(key) ?? { ...field, key, users: [] };
        known.users.push(AI_TASK_LABELS[task.id] ?? task.id);
        fields.set(key, known);
      }
    return [
      {
        area,
        name: AI_RULES_AREA_NAMES[area],
        tasks: ofArea,
        fields: [...fields.values()],
      },
    ];
  });
}

/** The area, or undefined when it has no task in the registry. */
export function rulesArea(area: AiRulesArea): CatalogArea | undefined {
  return rulesAreas().find((known) => known.area === area);
}

/** The defaults of every field of the area: the content of version 0. */
export const defaultsOf = ({ fields }: CatalogArea): Record<string, string> =>
  Object.fromEntries(fields.map(({ key, default: value }) => [key, value]));
