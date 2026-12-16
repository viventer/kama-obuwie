import "server-only";

import type { BackgroundOperation } from "@/server/background-actions/types";
import { PUBLISH_OPERATION_TYPE, PublishSettingsSchema } from "../schemas";

/**
 * Creates one bundle on Allegro and first deletes the automatic ones that stand in its way (spec §3.4). One item is one
 * part of a proposal, `partItemKey`. No `repeatRisk`: Allegro refuses a second bundle for the same offers, and the lock
 * of F9 excludes two requests at the same moment.
 */
export const publishOperation: BackgroundOperation<
  typeof PublishSettingsSchema
> = {
  type: PUBLISH_OPERATION_TYPE,
  label: "Zestawy obuwia",
  itemNoun: ["zestaw", "zestawy", "zestawów"],
  settings: PublishSettingsSchema,
  parallelism: 3,
  async perform() {
    throw new Error("not implemented");
  },
  async verify() {
    throw new Error("not implemented");
  },
  /** "Wyświetl we wszystkich": saves the bundle we created again, so Allegro counts again where it is displayed. */
  async resolveWarning() {
    throw new Error("not implemented");
  },
};
