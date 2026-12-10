import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { BASE_URL, COMPOSE_PROJECT } from "./constants";

function docker(args: string[], host: string | undefined): void {
  const prefix = host ? ["-H", host] : [];
  execFileSync("docker", [...prefix, ...args], { stdio: "inherit" });
}

function flush(host: string | undefined): void {
  docker(["compose", "-p", COMPOSE_PROJECT, "exec", "-T", "redis", "redis-cli", "FLUSHALL"], host);
}

function restartApp(host: string | undefined): void {
  docker(["compose", "-p", COMPOSE_PROJECT, "restart", "app"], host);
}

async function waitForApp(): Promise<void> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(BASE_URL, { redirect: "manual", signal: AbortSignal.timeout(5_000) });
      if (response.status < 500) return;
    } catch {
      // Kontener jeszcze wstaje.
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`Aplikacja na ${BASE_URL} nie wstała po restarcie.`);
}

/**
 * FLUSHALL Redisa stacku i restart aplikacji. Next trzyma token Allegro w pamięci procesu,
 * więc samo FLUSHALL zostawia status „niepołączone”, dopóki proces nie wstanie od nowa.
 * Nie zmienia kontekstu Dockera.
 */
export async function flushStackRedis(): Promise<void> {
  const sock = `${process.env.HOME}/.docker/desktop/docker.sock`;
  const host = existsSync("/var/run/docker.sock") ? undefined : existsSync(sock) ? `unix://${sock}` : null;
  if (host === null) {
    throw new Error("FLUSHALL nie doszedł do skutku: demon Dockera nie jest dostępny. Kontekstu Dockera nie zmieniam.");
  }
  try {
    flush(host);
    restartApp(host);
  } catch (error) {
    if (host) throw error;
    const fallback = `unix://${sock}`;
    if (!existsSync(sock)) throw error;
    flush(fallback);
    restartApp(fallback);
  }
  await waitForApp();
}
