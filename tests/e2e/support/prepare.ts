import { BASE_URL } from "./constants";
import { flushStackRedis } from "./flush-redis";
import { leaseAllegroToken } from "./lease";
import { applyE2eEnv } from "./own-db-guard";

async function assertAppUp(): Promise<void> {
  try {
    const response = await fetch(BASE_URL, { redirect: "manual", signal: AbortSignal.timeout(5_000) });
    if (response.status >= 500) throw new Error(`Aplikacja na ${BASE_URL} zwraca HTTP ${response.status}.`);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Aplikacja")) throw error;
    throw new Error(`Aplikacja na ${BASE_URL} nie odpowiada. Nie czyszczę bazy ani Redisa.`);
  }
}

async function main(): Promise<void> {
  applyE2eEnv();
  await assertAppUp();
  await flushStackRedis();
  const { wipeAndSeed } = await import("./seed-runner");
  await wipeAndSeed();
  console.log("seed ok");
  leaseAllegroToken();
  const { loginAndWarm } = await import("./auth");
  await loginAndWarm();
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Przygotowanie E2E nie powiodło się.";
  console.error(message);
  process.exit(1);
});
