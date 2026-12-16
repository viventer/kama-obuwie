"use server";

import { refresh } from "next/cache";
import { createAction } from "@/server/action";
import {
  AcceptDemoSchema,
  GenerateDemoSchema,
  SaveDemoNoteSchema,
} from "./schemas";
import { acceptDemo, generateDemo, saveDemoNote } from "./server/service";

/**
 * Actions of the test page, `/admin-panel/dev/ai`. In production the service refuses every one of them. A feature has
 * the same two actions for its field: one that generates and one that accepts.
 */

export const generateDemoAction = createAction(
  "ai.generateDemo",
  GenerateDemoSchema,
  (actor, input) => generateDemo(actor, input),
);

export const acceptDemoAction = createAction(
  "ai.acceptDemo",
  AcceptDemoSchema,
  async (actor, input) => {
    await acceptDemo(actor, input);
    // Else "Back" shows the page kept in the browser, with the text from before the acceptance.
    refresh();
  },
);

export const saveDemoNoteAction = createAction(
  "ai.saveDemoNote",
  SaveDemoNoteSchema,
  async (actor, input) => {
    await saveDemoNote(actor, input);
  },
);
