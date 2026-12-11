import { expect, it, vi } from "vitest";
import { z } from "zod";
import { createAction } from "@/server/action";
import { asRole } from "../../support/session";

it("an unexpected error reaches the user as a general message and is logged with the action name", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const action = createAction("test.action", z.object({}), async () => {
    throw new Error("internal detail");
  });

  const result = await asRole("ADMIN", () => action({}));

  expect(result).toEqual({
    ok: false,
    error: {
      code: "INTERNAL",
      message: "Wystąpił nieoczekiwany błąd. Spróbuj ponownie.",
    },
  });
  expect(String(error.mock.calls[0]?.[0])).toContain("test.action");
  error.mockRestore();
});
