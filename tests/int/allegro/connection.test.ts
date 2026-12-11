import { expect, it } from "vitest";
import { getAllegroConnection } from "@/integrations/allegro/auth";
import { connectFakeAllegro } from "../../drivers/orders";

it("the AL1 account is connected when the token is only in Firestore and Redis is empty", async () => {
  await connectFakeAllegro();

  expect(await getAllegroConnection()).toEqual({
    AL1: true,
    configured: { AL1: true },
  });
});
