import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/sync/allegro-orders/route";
import { buildFrontendOrder } from "../../fixtures/frontend-order";
import { buildOffer } from "../../fixtures/offer";
import { buildOrder } from "../../fixtures/order";
import { seedOffer, seedOrder } from "../../fixtures/seed";
import { knownBug } from "../../support/known-bug";
import { callRouteWithRequest, type RouteHandler } from "../../support/route";
import { signedQstashRequest } from "../../support/qstash";

describe("mechanizm znanych błędów", () => {
  // Obecnie handler RZUCA (Next zamieni to na 500) zamiast zwrócić 401. Weryfikacja podpisu: upstash/qstashRoute.ts.
  knownBug("B2", "zły podpis QStash zwraca 401 (a nie wyjątek/500)", async () => {
    const request = await signedQstashRequest("http://localhost:3000/api/sync/allegro-orders", {}, { signingKey: "sig_wrong" });
    const outcome = await callRouteWithRequest(POST as RouteHandler, request).then(
      (r) => ({ status: r.status }),
      (e: unknown) => ({ threw: String(e) }),
    );
    expect(outcome).toEqual({ status: 401 });
  });

  it("fixtures przechodzą schematy aplikacji i zapisują się w emulatorze", async () => {
    const offerId = await seedOffer(buildOffer());
    const orderId = await seedOrder(buildOrder("P24"));
    const { adminDB } = await import("@/firebase/firebaseAdmin");
    expect((await adminDB.collection("offers").doc(offerId).get()).exists).toBe(true);
    expect((await adminDB.collection("orders").doc(orderId).get()).data()?.paymentType).toBe("P24");
    expect(buildFrontendOrder({ items: [{ price: 0.01 }] }).shoppingCartItems[0].price).toBe(0.01);
  });

  it("niepoprawny fixture kończy się głośnym błędem", () => {
    expect(() => buildOffer({ title: "x" })).toThrow(/Fixture offer niezgodny ze schematem.*title/);
    expect(() => buildOrder("COD", { lineItems: [] })).toThrow(/Fixture order/);
  });
});
