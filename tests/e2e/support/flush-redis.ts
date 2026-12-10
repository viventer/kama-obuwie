import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { COMPOSE_PROJECT } from "./constants";

function run(host: string | undefined): void {
  const prefix = host ? ["-H", host] : [];
  execFileSync(
    "docker",
    [...prefix, "compose", "-p", COMPOSE_PROJECT, "exec", "-T", "redis", "redis-cli", "FLUSHALL"],
    { stdio: "inherit" },
  );
}

/** FLUSHALL Redisa stacku. Nie zmienia kontekstu Dockera. */
export function flushStackRedis(): void {
  try {
    run(undefined);
    return;
  } catch {
    const sock = `${process.env.HOME}/.docker/desktop/docker.sock`;
    if (!existsSync(sock)) {
      throw new Error("FLUSHALL nie doszedł do skutku: demon Dockera nie jest dostępny. Kontekstu Dockera nie zmieniam.");
    }
    run(`unix://${sock}`);
  }
}
