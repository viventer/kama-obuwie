import { randomBytes } from "node:crypto";

const OWN_PREFIX = /^KT-\d{4}T\d{4}-[0-9a-f]{4}-/;

function utcStamp(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(date.getUTCMonth() + 1)}${p(date.getUTCDate())}T${p(date.getUTCHours())}${p(date.getUTCMinutes())}`;
}

const runId = `${utcStamp()}-${randomBytes(2).toString("hex")}`;

/** Prefix `KT-<runId>-` of everything a run creates in a sandbox. One per process, so cleanup only reaches own objects. */
export function sandboxDataPrefix(): string {
  return `KT-${runId}-`;
}

export function assertOwnSandboxId(id: string): void {
  if (!OWN_PREFIX.test(id))
    throw new Error(
      "Sandbox object id must start with KT-<runId>- of this run",
    );
}
