import { requireRequestContext } from "./request-context";

/** `next/cache` shim. The app only uses `revalidatePath` and `refresh`; there is nothing to invalidate here. */
export function revalidatePath(): void {
  requireRequestContext("revalidatePath()");
}

export function refresh(): void {
  requireRequestContext("refresh()");
}
