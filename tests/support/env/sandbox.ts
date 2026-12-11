import { readAllowlistedDevEnv } from "../../../scripts/test/allegro-token-lease";
import { emulatorEnv } from "./emulator";
import {
  assertNodeVersion,
  assertSandboxEnv,
  INT_ENV_ALLOWLIST,
} from "./guards";

assertNodeVersion();

/**
 * Env of the `sandbox` layer. From .env.dev only the sandbox key allowlist is taken; Firebase and Upstash
 * are local (emulator + SRH). The app data lives in the worker's own namespace (see `emulatorEnv`),
 * so sandbox projects running in parallel never share emulator state.
 */
const keep = [...INT_ENV_ALLOWLIST, "KAMA_DEV_ENV_FILE"];
for (const name of Object.keys(process.env)) {
  if (
    !keep.some((rule) =>
      typeof rule === "string" ? rule === name : rule.test(name),
    )
  )
    delete process.env[name];
}

Object.assign(
  process.env,
  readAllowlistedDevEnv(),
  emulatorEnv("sandbox-dummy-api-key"),
  {
    QSTASH_URL: "http://127.0.0.1:20906",
    QSTASH_TOKEN:
      "eyJVc2VySUQiOiJkZWZhdWx0VXNlciIsIlBhc3N3b3JkIjoiZGVmYXVsdFBhc3N3b3JkIn0=",
    QSTASH_CURRENT_SIGNING_KEY: "sig_7kYjw48mhY7kAjqNGcy6cr29RJ6r",
    QSTASH_NEXT_SIGNING_KEY: "sig_5ZB6DVzB1wjE8S6rZ7eenA8Pdnhs",
    NEXT_PUBLIC_BASE_URL: "http://127.0.0.1:9",
    INTERNAL_BASE_URL: "http://127.0.0.1:9",
  },
);

assertSandboxEnv();
