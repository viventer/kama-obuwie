import { spawnSync } from "node:child_process";
import { DATABASE_ID } from "./constants";

const SAFE = /dzierżawa AL1: zapisano access token|spróbuj po \d{2}:\d{2}|lokalny Redis|Odmowa|przerwane|brakuje|Użycie:/;

function safeText(text: string): string {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => SAFE.test(line))
    .join("\n");
}

function spawn(args: string[], env: NodeJS.ProcessEnv): { status: number | null; stdout: string; safe: string } {
  const child = spawnSync(process.execPath, args, {
    cwd: process.cwd(),
    encoding: "utf8",
    env,
  });
  return {
    status: child.status,
    stdout: child.stdout ?? "",
    safe: safeText(`${child.stdout ?? ""}\n${child.stderr ?? ""}`),
  };
}

/** Oficjalny skrypt dzierżawy. Przy „spróbuj po HH:MM” nie ponawia i nie rotuje tokenu. */
export function leaseAllegroToken(): "copy" | "refresh" {
  const env = { ...process.env, TEST_SLOT: process.env.TEST_SLOT ?? "4" };
  const probe = spawn(["--import", "tsx", "tests/e2e/support/probe-lease.ts"], env);
  const kind = probe.stdout.trim().split("\n").at(-1) ?? "";
  const lease = spawn(
    ["--import", "tsx", "scripts/test/allegro-token-lease.ts", "--target", "firestore", "--database", DATABASE_ID],
    env,
  );
  const message = lease.safe || "(brak bezpiecznego komunikatu)";
  if (kind.startsWith("too-soon") || /spróbuj po/.test(message)) {
    throw new Error(`Dzierżawa bez rotacji: ${/spróbuj po/.test(message) ? message : kind}.`);
  }
  if (lease.status !== 0 || !message.includes("zapisano access token")) {
    throw new Error(`Dzierżawa nie powiodła się: ${message}.`);
  }
  if (kind !== "copy" && kind !== "refresh") {
    throw new Error(`Dzierżawa zapisana, ale nie rozróżniam kopiowania od odświeżenia (${kind || "brak"}).`);
  }
  console.log(`dzierżawa AL1: ${kind === "copy" ? "skopiowano access token" : "odświeżono i zapisano access token"}`);
  return kind;
}
