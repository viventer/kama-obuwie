import "server-only";

import { publicEnv } from "@/lib/public-env";
import {
  checkOperation,
  publishOperation,
} from "@/modules/bundles/server/service";
import { closeDraft, cutoutOperation } from "@/modules/drafts/server/service";
import { modelPublication } from "@/modules/offers/server/service";
import { highlightOperation } from "@/modules/promotions/server/service";
import type {
  BackgroundOperation,
  SystemTask,
} from "@/server/background-actions/types";
import { AppError } from "@/server/errors";
import { systemTasks } from "./system-tasks";
import { testOperation } from "./test-operation";

/** Features export their operations from their `server/service.ts`; they are listed here. */
const operations: BackgroundOperation[] = [
  {
    ...modelPublication,
    // Here, because offers cannot import drafts.
    onFinished: async (_summary, { settings }) => {
      const { draftId } = modelPublication.settings.parse(settings);
      if (draftId) await closeDraft({ draftId });
    },
  },
  highlightOperation,
  cutoutOperation,
  checkOperation,
  publishOperation,
  // Only outside production (implementation.md §5, S1 rule 12): a message of the test type is dropped there.
  ...(publicEnv.nodeEnv === "production" ? [] : [testOperation]),
];

/** The registry: the operation of a type. Features export their operations from their `server/service.ts`. */
export function getOperation(type: string): BackgroundOperation {
  const operation = operations.find((candidate) => candidate.type === type);
  if (!operation)
    throw new AppError("NOT_FOUND", "Nieznany rodzaj akcji w tle.");
  return operation;
}

/** type → label of every registered operation, for the "Rodzaj" filter. */
export function operationLabels(): Record<string, string> {
  return Object.fromEntries(
    operations.map((operation) => [operation.type, operation.label]),
  );
}

const DEFAULT_NOUN: [string, string, string] = [
  "element",
  "elementy",
  "elementów",
];

/** type → the item noun of every registered operation, for "3 zamówienia". */
export function operationNouns(): Record<string, [string, string, string]> {
  return Object.fromEntries(
    operations.map((operation) => [
      operation.type,
      operation.itemNoun ?? DEFAULT_NOUN,
    ]),
  );
}

/**
 * The automatic task behind the action `system:<key>`. Its "Ponów" calls `rerun` and never `retryItems`, which refuses
 * the `system` type.
 */
export function getSystemTask(key: string): SystemTask {
  const task = systemTasks.find((candidate) => candidate.key === key);
  if (!task)
    throw new AppError(
      "NOT_FOUND",
      "Tego zadania automatycznego nie da się uruchomić stąd.",
    );
  return task;
}
