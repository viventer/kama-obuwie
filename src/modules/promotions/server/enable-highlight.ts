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

  async perform() {
    throw new Error("not implemented");
  },

  async verify() {
    throw new Error("not implemented");
  },
};
