import { afterEach, describe, expect, it } from "vitest";
import {
  assertEmulatorsOnlyWithDemoProject,
  getFirebaseEnv,
  getP24Env,
  isInpostGlobalConfigured,
  validateAllEnv,
} from "@/server/env";

const P24_NAMES = [
  "P24_MERCHANT_ID",
  "P24_API_KEY",
  "P24_CRC",
  "NEXT_PUBLIC_P24_API_BASE_URL",
  "NEXT_PUBLIC_P24_BASE_URL",
  "NEXT_PUBLIC_BASE_URL",
] as const;

const FIREBASE_NAMES = [
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "FIREBASE_PRIVATE_KEY",
  "FIREBASE_CLIENT_EMAIL",
  "NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL",
] as const;

const saved = new Map<string, string | undefined>();

function setEnv(values: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(values)) {
    if (!saved.has(name)) saved.set(name, process.env[name]);
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

afterEach(() => {
  for (const [name, value] of saved) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  saved.clear();
});

describe("env groups", () => {
  it("names the missing variables and never prints values", () => {
    setEnv({
      P24_MERCHANT_ID: "secret-merchant-value",
      P24_API_KEY: "secret-api-key-value",
      P24_CRC: undefined,
      NEXT_PUBLIC_P24_API_BASE_URL: "https://p24.example/api",
      NEXT_PUBLIC_P24_BASE_URL: "https://p24.example",
      NEXT_PUBLIC_BASE_URL: "",
    });

    let message = "";
    try {
      getP24Env();
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain("P24_CRC");
    expect(message).toContain("NEXT_PUBLIC_BASE_URL");
    expect(message).not.toContain("P24_MERCHANT_ID");
    expect(message).not.toContain("secret-");
    expect(message).not.toContain("p24.example");
  });

  it("follows changes of the variables after the first check", () => {
    const values = Object.fromEntries(P24_NAMES.map((n) => [n, `value-${n}`]));
    setEnv(values);
    expect(getP24Env().P24_CRC).toBe("value-P24_CRC");

    setEnv({ P24_CRC: undefined });
    expect(() => getP24Env()).toThrow("P24_CRC");
  });

  it("reads the old service account email name as a fallback", () => {
    setEnv({
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-x",
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "demo-x.appspot.com",
      FIREBASE_PRIVATE_KEY: "key",
      FIREBASE_CLIENT_EMAIL: undefined,
      NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL: "old@example.com",
    });
    expect(getFirebaseEnv().FIREBASE_CLIENT_EMAIL).toBe("old@example.com");

    setEnv({ FIREBASE_CLIENT_EMAIL: "new@example.com" });
    expect(getFirebaseEnv().FIREBASE_CLIENT_EMAIL).toBe("new@example.com");
  });

  it("reports every group with missing variables", () => {
    setEnv(Object.fromEntries(FIREBASE_NAMES.map((n) => [n, undefined])));
    setEnv({ P24_CRC: undefined, GOOGLE_MERCHANT_ID: undefined });

    const problems = validateAllEnv();

    expect(problems.some((line) => line.startsWith("core: "))).toBe(true);
    expect(problems.some((line) => line.startsWith("p24: "))).toBe(true);
    expect(problems.some((line) => line.startsWith("gmc: "))).toBe(true);
  });
});

describe("InPost Returns API keys (F8)", () => {
  const names = [
    "INPOST_GLOBAL_BASE_URL",
    "INPOST_GLOBAL_CLIENT_ID",
    "INPOST_GLOBAL_CLIENT_SECRET",
    "INPOST_GLOBAL_ORGANIZATION_ID",
  ];
  const problems = () =>
    validateAllEnv().filter((line) => line.startsWith("inpostGlobal"));

  it("may all be missing, but a part of them is a problem", () => {
    setEnv(Object.fromEntries(names.map((name) => [name, undefined])));
    expect(problems()).toEqual([]);
    expect(isInpostGlobalConfigured()).toBe(false);

    setEnv({ INPOST_GLOBAL_CLIENT_ID: "secret-id" });
    expect(problems()).toEqual([
      "inpostGlobal: INPOST_GLOBAL_BASE_URL, INPOST_GLOBAL_CLIENT_SECRET, INPOST_GLOBAL_ORGANIZATION_ID",
    ]);
    expect(isInpostGlobalConfigured()).toBe(false);

    setEnv(Object.fromEntries(names.map((name) => [name, "value"])));
    expect(problems()).toEqual([]);
    expect(isInpostGlobalConfigured()).toBe(true);
  });
});

describe("emulator guard (B26)", () => {
  it("refuses an emulator host with a non-demo project", () => {
    expect(() =>
      assertEmulatorsOnlyWithDemoProject({
        FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "kama-obuwie-ap",
      }),
    ).toThrow("FIRESTORE_EMULATOR_HOST");
    expect(() =>
      assertEmulatorsOnlyWithDemoProject({
        FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
      }),
    ).toThrow("FIREBASE_AUTH_EMULATOR_HOST");
  });

  it("allows a demo project and a start without emulators", () => {
    expect(() =>
      assertEmulatorsOnlyWithDemoProject({
        FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-kama",
      }),
    ).not.toThrow();
    expect(() =>
      assertEmulatorsOnlyWithDemoProject({
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "kama-obuwie-ap",
        FIRESTORE_EMULATOR_HOST: "",
      }),
    ).not.toThrow();
  });
});
