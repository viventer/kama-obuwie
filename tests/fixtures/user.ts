import type { z } from "zod";
import { UserSchema } from "@/server/auth/user-schema";
import { parseFixture } from "./build";

export function buildUser(overrides: Partial<z.input<typeof UserSchema>> = {}) {
  return parseFixture("user", UserSchema, {
    email: "jan@test.local",
    firstName: "Jan",
    lastName: "Kowalski",
    role: "VERIFIED",
    ...overrides,
  });
}
