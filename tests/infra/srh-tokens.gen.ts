// Generates the SRH token file: token "s<slot>w<worker>" -> Redis database slot * 9 + worker.
// Worker 0 is for runs without Vitest workers (sandbox, e2e); Vitest workers are 1..8.
// Usage: node tests/infra/srh-tokens.gen.ts > srh-tokens.json (Node 22.18+ strips types).
export const SLOTS = 16;
export const WORKERS_PER_SLOT = 9;
export const REDIS_DATABASES = SLOTS * WORKERS_PER_SLOT;

export const redisDb = (slot: number, worker: number): number =>
  slot * WORKERS_PER_SLOT + worker;
export const srhToken = (slot: number, worker: number): string =>
  `s${slot}w${worker}`;

type TokenEntry = {
  srh_id: string;
  connection_string: string;
  max_connections: number;
};

export function buildTokens(host = "redis"): Record<string, TokenEntry> {
  const tokens: Record<string, TokenEntry> = {};
  for (let slot = 0; slot < SLOTS; slot++) {
    for (let worker = 0; worker < WORKERS_PER_SLOT; worker++) {
      const token = srhToken(slot, worker);
      tokens[token] = {
        srh_id: token,
        connection_string: `redis://${host}:6379/${redisDb(slot, worker)}`,
        max_connections: 3,
      };
    }
  }
  return tokens;
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "")
) {
  process.stdout.write(`${JSON.stringify(buildTokens(), null, 2)}\n`);
}
