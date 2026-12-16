import "server-only";

import { publicEnv } from "@/lib/public-env";
import { actorIdOf } from "@/server/ai/limits";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { DemoField } from "../schemas";

/** The data of the test page, per person: what a feature keeps in its own documents. Does not exist in production. */
export function demoOf(actor: Actor): {
  subjectKey: string;
  ref: FirebaseFirestore.DocumentReference<Partial<DemoField>>;
} {
  authorize(actor, "panel.access");
  if (publicEnv.nodeEnv === "production")
    throw new AppError("NOT_FOUND", "Ta funkcja nie istnieje.");
  const id = actorIdOf(actor);
  return {
    subjectKey: `demo_${id}`,
    ref: adminDB.collection("aiDemo").doc(id),
  };
}
