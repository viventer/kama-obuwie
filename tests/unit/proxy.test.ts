import {
  getRedirectUrl,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "@/proxy";

const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });

describe("proxy matcher", () => {
  it.each(["/admin-panel", "/admin-panel/orders/processing"])(
    "runs for the panel: %s",
    (url) => {
      expect(matches(url)).toBe(true);
    },
  );

  // The E2E login test cannot see a matcher that grew too wide: the page
  // check redirects the same way. A proxy on the store or the API would
  // slow every visitor and every webhook.
  it.each([
    "/",
    "/product/123",
    "/listing/butyy",
    "/api/orders",
    "/api/p24/status",
    "/admin-auth/login",
    "/admin-panelx",
  ])("does not run for %s", (url) => {
    expect(matches(url)).toBe(false);
  });
});

describe("proxy", () => {
  const request = (cookie?: string) =>
    new NextRequest("https://shop.test/admin-panel/orders?tab=1", {
      headers: cookie ? { cookie } : {},
    });

  it("redirects to the login screen without the session cookie", () => {
    const response = proxy(request());
    expect(getRedirectUrl(response)).toBe("https://shop.test/admin-auth/login");
  });

  it("treats an empty session cookie as absent", () => {
    const response = proxy(request("sessionId="));
    expect(getRedirectUrl(response)).toBe("https://shop.test/admin-auth/login");
  });

  it("lets the request through when the cookie exists", () => {
    const response = proxy(request("sessionId=anything"));
    expect(getRedirectUrl(response)).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
