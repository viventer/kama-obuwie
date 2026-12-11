import { requireRequestContext } from "./request-context";

/** `next/cache` shim. The app only uses `revalidatePath`; it has nothing to invalidate here. */
export function revalidatePath(): void {
  requireRequestContext("revalidatePath()");
}
