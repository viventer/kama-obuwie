import "server-only";
import { assertDevStackIsIsolated } from "@/lib/devStackGuard";
import {
  assertEmulatorsOnlyWithDemoProject,
  validateAllEnv,
} from "@/server/env";

// Called by register() in instrumentation.ts when the server starts.
export function runStartupChecks(): void {
  try {
    assertDevStackIsIsolated();
    assertEmulatorsOnlyWithDemoProject();

    const problems = validateAllEnv();
    if (problems.length > 0) {
      const message = `Missing environment variables:\n- ${problems.join("\n- ")}`;
      // Dev stacks often lack some sandbox keys, so outside production this only logs.
      if (process.env.NODE_ENV === "production") throw new Error(message);
      console.error(message);
    }
  } catch (error) {
    if (process.env.NODE_ENV !== "production") throw error;
    // Next.js logs an error thrown from register() and keeps serving 500s. Cloud Run
    // would count that as a healthy start, so the process exits: a failed start keeps
    // the previous revision serving.
    console.error(error);
    process.exit(1);
  }
}
