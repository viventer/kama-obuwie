import "server-only";

import type { SystemTask } from "@/server/background-actions/types";

/**
 * The automatic tasks that report failures to the background actions list. `getSystemTask` in `operations.ts`
 * looks them up here by key. Owner: agent P1 (offers sync, GMC availability, Allegro orders).
 */
export const systemTasks: SystemTask[] = [];
