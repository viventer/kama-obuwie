import "server-only";

import type { BackgroundOperation } from "@/server/background-actions/types";
import { CHECK_OPERATION_TYPE, CheckSettingsSchema } from "../schemas";

/**
 * "Przygotuj propozycje": reads the offers and the bundles from Allegro, makes the proposals and replaces the previous
 * ones. Changes nothing on Allegro. One item, `CHECK_ITEM_KEY`.
 */
export const checkOperation: BackgroundOperation<typeof CheckSettingsSchema> = {
  type: CHECK_OPERATION_TYPE,
  label: "Propozycje zestawów",
  itemNoun: ["sprawdzenie", "sprawdzenia", "sprawdzeń"],
  settings: CheckSettingsSchema,
  parallelism: 1,
  async perform() {
    throw new Error("not implemented");
  },
  async verify() {
    throw new Error("not implemented");
  },
};
