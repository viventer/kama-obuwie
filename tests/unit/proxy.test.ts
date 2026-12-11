import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { expect, it } from "vitest";
import { config } from "@/proxy";

// The redirect itself is covered by the E2E login test. That test cannot see a matcher that grew too wide, and a proxy
// on the store or the API would slow every visitor and every webhook.
it("the proxy runs for the panel only", () => {
  const matched = [
    "/admin-panel",
    "/admin-panel/orders/new",
    "/",
    "/product/123",
    "/api/p24/status",
    "/admin-auth/login",
  ].filter((url) => unstable_doesMiddlewareMatch({ config, url }));
  expect(matched).toEqual(["/admin-panel", "/admin-panel/orders/new"]);
});
