import { describe, expect, it } from "vitest";
import { qstashPostHandler } from "@/upstash/qstashRoute";
import { AuthorizationError, getSessionUser, requireUser } from "@/server-actions/auth/session";
import { callRouteWithRequest } from "../../support/route";
import { signedQstashRequest } from "../../support/qstash";
import { asAnonymous, asRole } from "../../support/session";

describe("sesje na emulatorach", () => {
  it("asRole(ADMIN): requireUser przechodzi i zwraca rolę z dokumentu użytkownika", async () => {
    const user = await asRole("ADMIN", () => requireUser());
    expect(user.role).toBe("ADMIN");
    expect(user.userId).not.toBe("");
  });

  it("anonim: requireUser rzuca UNAUTHORIZED", async () => {
    const error = await asAnonymous(() => requireUser()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AuthorizationError);
    expect((error as AuthorizationError).code).toBe("UNAUTHORIZED");
  });

  it("UNVERIFIED nie ma dostępu do ról ADMIN (FORBIDDEN), ale ma sesję", async () => {
    await asRole("UNVERIFIED", async () => {
      expect(await getSessionUser()).toMatchObject({ role: "UNVERIFIED" });
      const error = await requireUser(["ADMIN"]).catch((e: unknown) => e);
      expect((error as AuthorizationError).code).toBe("FORBIDDEN");
    });
  });
});

describe("QStash: prawdziwy podpis HS256", () => {
  const url = "http://localhost:3000/api/sync/smoke";
  const handler = qstashPostHandler("smoke", async () => Response.json({ ok: true }));

  it("poprawny podpis przechodzi", async () => {
    const { status } = await callRouteWithRequest(handler, await signedQstashRequest(url, { a: 1 }));
    expect(status).toBe(200);
  });

  it("podpis innym kluczem jest odrzucony", async () => {
    const request = await signedQstashRequest(url, { a: 1 }, { signingKey: "sig_wrong" });
    await expect(callRouteWithRequest(handler, request)).rejects.toThrow(/signature verification failed/);
  });
});
