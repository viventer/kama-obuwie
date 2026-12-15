import "server-only";

import type { BackgroundOperation } from "@/server/background-actions/types";
import { HIGHLIGHT_OPERATION_TYPE, HighlightSettingsSchema } from "../schemas";

/** Switches on one highlight and its end after 10 days. The only code that spends money on highlights. */
export const highlightOperation: BackgroundOperation<
  typeof HighlightSettingsSchema
> = {
  type: HIGHLIGHT_OPERATION_TYPE,
  label: "Wyróżnienia",
  itemNoun: ["oferta", "oferty", "ofert"],
  settings: HighlightSettingsSchema,
  parallelism: 3,

  /**
   * Once the highlight is on, this never throws: a renewal that could not be switched off is a success with a
   * `warning`, because a failure or a retry would hide an offer that is already paid for.
   */
  async perform() {
    throw new Error("not implemented");
  },

  /**
   * The engine skips `perform` after "done", so with our own intent and a running package this must finish the job:
   * switch the renewal off, save the history, and answer "done", with a `warning` when the renewal stays on.
   */
  async verify() {
    throw new Error("not implemented");
  },
};
