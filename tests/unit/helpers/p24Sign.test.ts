import { describe, expect, it } from "vitest";
import {
  computeP24Sign,
  p24NotificationSignParams,
} from "@/integrations/p24/sign";

describe("P24 notification sign", () => {
  it("matches a hash computed outside the app", () => {
    // Expected value: printf '%s' '<the JSON below>' | sha384sum
    // JSON: {"merchantId":4,"posId":4,"sessionId":"session-vector-1","amount":19900,"originAmount":19900,
    //        "currency":"PLN","orderId":123456789,"methodId":25,"statement":"p24-123456789","crc":"unit-test-crc"}
    const params = p24NotificationSignParams(
      {
        merchantId: 4,
        posId: 4,
        sessionId: "session-vector-1",
        amount: 19900,
        originAmount: 19900,
        currency: "PLN",
        orderId: 123456789,
        methodId: 25,
        statement: "p24-123456789",
      },
      "unit-test-crc",
    );

    expect(computeP24Sign(params)).toBe(
      "f59f7a2989f63b962bbfbf1875a508ef367115cada3e7ec0b91ae9254849930c9070e50b72c37a7fea63bffd7478dfa4",
    );
  });
});
