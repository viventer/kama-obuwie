import { describe, expect, it } from "vitest";
import { assertIntEnv } from "../../support/env/guards";

describe("env int: zmienne z powłoki nie przeciekają", () => {
  it("klucze integracji z powłoki są usunięte, a QSTASH_URL wskazuje na martwy port lokalny", () => {
    expect(process.env.GOOGLE_MERCHANT_PRIVATE_KEY).toBeUndefined();
    expect(Object.keys(process.env).filter((name) => /^(GOOGLE_MERCHANT_|AL1_|ALLEGRO_|P24_)/.test(name))).toEqual([]);
    expect(process.env.QSTASH_URL).toBe("http://127.0.0.1:9");
  });

  it("assertIntEnv odrzuca zakazane zmienne i publiczny QStash", () => {
    expect(() => assertIntEnv({ ...process.env, GOOGLE_MERCHANT_PRIVATE_KEY: "x" })).toThrow(/GOOGLE_MERCHANT_PRIVATE_KEY/);
    expect(() => assertIntEnv({ ...process.env, QSTASH_URL: "https://qstash.upstash.io" })).toThrow(/QSTASH_URL/);
    expect(() => assertIntEnv({ ...process.env, RESEND_API_KEY: "re_real" })).toThrow(/RESEND_API_KEY/);
  });
});
