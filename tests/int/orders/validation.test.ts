import { placeOrder } from "../../drivers/checkout";
import { seedDtcOffer } from "../../drivers/orders";
import { knownBug } from "../../support/known-bug";
import { asAnonymous } from "../../support/session";
import {
  codFrontendOrder,
  expectClientRefusal,
  isolateTests,
} from "./_fixtures";

isolateTests();

knownBug(
  "B3",
  "an out-of-stock size is refused with 400 or 409 and a message for the customer",
  async () => {
    const { id: offerId } = await seedDtcOffer({
      availability: { "38": { value: "0" } },
    });
    await expectClientRefusal(
      await asAnonymous(() => placeOrder(codFrontendOrder(offerId))),
    );
  },
);
