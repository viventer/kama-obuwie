import "server-only";

import { AppError } from "@/server/errors";
import type { HistoryActor, StoredStoreReturn } from "../schemas";
import { changeReturn, type ReturnChange } from "./return-document";

class NothingToChange extends Error {}

/**
 * `changeReturn` for work that nobody asked for: the parcel refresh and the job. `decide` sees the return as it is inside
 * the transaction and returns the change, or null when the return no longer needs it (an employee was faster). Then
 * nothing is saved and the result is null, which is no error. The same for a return that is gone and for a status that
 * is no longer allowed to change, so the work goes on with the next return.
 */
export async function changeReturnIf(
  returnId: string,
  decide: (current: StoredStoreReturn) => ReturnChange | null,
  history?: { by: HistoryActor; text: string },
): Promise<StoredStoreReturn | null> {
  try {
    return await changeReturn(
      returnId,
      (current) => {
        const change = decide(current);
        if (!change) throw new NothingToChange();
        return change;
      },
      history,
    );
  } catch (error) {
    if (
      error instanceof NothingToChange ||
      (error instanceof AppError &&
        (error.code === "CONFLICT" || error.code === "NOT_FOUND"))
    ) {
      return null;
    }
    throw error;
  }
}
