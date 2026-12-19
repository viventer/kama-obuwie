import { vi } from "vitest";
import { INPOST_GLOBAL_ORGANIZATION_ID } from "./fakeInpostGlobal";
import { fake } from "./fakeServices";

/**
 * Keys of the InPost Returns API that lead to the fake. Without them the customer's form is closed, so a test asks for
 * them. `vi.unstubAllEnvs()` takes them away.
 */
export function connectFakeInpostGlobal(): void {
  vi.stubEnv("INPOST_GLOBAL_BASE_URL", fake.url);
  vi.stubEnv("INPOST_GLOBAL_CLIENT_ID", "fixture");
  vi.stubEnv("INPOST_GLOBAL_CLIENT_SECRET", "fixture");
  vi.stubEnv("INPOST_GLOBAL_ORGANIZATION_ID", INPOST_GLOBAL_ORGANIZATION_ID);
}
