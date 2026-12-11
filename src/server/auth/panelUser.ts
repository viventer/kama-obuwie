import "server-only";

import { adminDB } from "@/server/firebase";
import { requirePageUser } from "./guards";
import type { Role } from "./permissions";

/** The signed-in user as the panel layout shows them. Redirects like `requirePageUser`. */
export async function requirePanelUser(): Promise<{
  email: string;
  role: Role;
}> {
  const actor = await requirePageUser();
  if (actor.kind !== "user") throw new Error("A page has no system actor");
  const user = await adminDB.collection("users").doc(actor.userId).get();
  const email: unknown = user.data()?.email;
  return { email: typeof email === "string" ? email : "", role: actor.role };
}
