import { assertDevStackIsIsolated } from "@/lib/devStackGuard";

export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    assertDevStackIsIsolated();
  }
}
