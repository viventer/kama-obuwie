import { execFileSync } from "node:child_process";
import { BASE_URL, COMPOSE_PROJECT, ROOT } from "./constants";

function compose(...args: string[]): void {
  execFileSync(
    "docker",
    ["compose", "-p", COMPOSE_PROJECT, "--project-directory", ROOT, ...args],
    { stdio: "inherit" },
  );
}

async function waitForApp(): Promise<void> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(BASE_URL, {
        redirect: "manual",
        signal: AbortSignal.timeout(5_000),
      });
      if (response.status < 500) return;
    } catch {
      // The container is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(
    `The app at ${BASE_URL} did not come back after the restart.`,
  );
}

/** FLUSHALL on this stack's Redis, then restart the app: Next keeps the Allegro token in process memory. */
export async function flushStackRedis(): Promise<void> {
  compose("exec", "-T", "redis", "redis-cli", "FLUSHALL");
  compose("restart", "app");
  await waitForApp();
}
