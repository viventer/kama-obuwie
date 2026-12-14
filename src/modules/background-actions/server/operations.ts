import "server-only";

import type { BackgroundOperation } from "@/server/background-actions/types";

/** The registry: the operation of a type. Features export their operations from their `server/service.ts`. */
export function getOperation(_type: string): BackgroundOperation {
  throw new Error("not implemented");
}

/** type → label of every registered operation, for the "Rodzaj" filter. */
export function operationLabels(): Record<string, string> {
  throw new Error("not implemented");
}
