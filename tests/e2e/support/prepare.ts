import { BASE_URL, DATABASE_ID } from "./constants";
import { flushStackRedis } from "./flush-redis";
import { leaseAllegroToken } from "./lease";
import { assertSafeToWipe } from "./own-db-guard";

async function main(): Promise<void> {
  assertSafeToWipe();
  await flushStackRedis();
  const { wipeAndSeed } = await import("./seed-runner");
  await wipeAndSeed();
  leaseAllegroToken();
  const { loginAndWarm } = await import("./auth");
  await loginAndWarm();
  console.log(`e2e ready on ${BASE_URL} (database ${DATABASE_ID})`);
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "E2E preparation failed.",
  );
  process.exit(1);
});
