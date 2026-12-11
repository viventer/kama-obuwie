import { describe, expect, it } from "vitest";
import { loginAs } from "../../drivers/auth";
import { withRequest } from "../../support/shims/next/request-context";

type Page = (props: {
  params: Promise<Record<string, string>>;
  searchParams: Promise<Record<string, string>>;
}) => unknown;

const PAGES = import.meta.glob(["../../../src/app/admin-panel/**/page.tsx"]);
const params = { id: "test-id", orderId: "test-id" };

/** Where each panel page redirects to, or what it did instead. */
async function redirects(
  cookies: Record<string, string>,
): Promise<Record<string, string>> {
  const results: Record<string, string> = {};
  for (const [path, load] of Object.entries(PAGES)) {
    const page = (await load()).default as Page;
    results[path] = await withRequest({ cookies }, async () => {
      await page({
        params: Promise.resolve(params),
        searchParams: Promise.resolve({}),
      });
      return "rendered";
    }).catch((error: { digest?: string }) =>
      String(error.digest ?? error).startsWith("NEXT_REDIRECT;")
        ? String(error.digest).split(";")[2]
        : `threw ${String(error)}`,
    );
  }
  return results;
}

const allTo = (target: string) =>
  Object.fromEntries(Object.keys(PAGES).map((path) => [path, target]));

describe("panel pages", () => {
  it("redirect before rendering without a session and for UNVERIFIED", async () => {
    expect(Object.keys(PAGES).length).toBeGreaterThan(30);
    expect(await redirects({})).toEqual(allTo("/admin-auth/login"));
    expect(await redirects((await loginAs("UNVERIFIED")).cookies)).toEqual(
      allTo("/admin-auth/unauthorized"),
    );
  }, 120_000);
});
