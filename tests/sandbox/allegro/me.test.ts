import { expect, it } from "vitest";
import {
  checkAccountInfo,
  getAllegroUserAccessTokens,
} from "@/server-actions/allegro/auth";
import { useEmulatorState } from "../../drivers/integrations/emulator";

useEmulatorState({ allegroLease: true });

it("the leased AL1 token opens GET /me on the store account", async () => {
  const { AL1 } = await getAllegroUserAccessTokens();
  expect(AL1).toBeTruthy();
  expect(await checkAccountInfo(AL1!)).toBe(true);
});
