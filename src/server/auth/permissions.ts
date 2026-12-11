export type Role = "UNVERIFIED" | "VERIFIED" | "ADMIN";

/**
 * The one access table. VERIFIED and ADMIN have the same rights (owner decision A2) and UNVERIFIED has none.
 * An ADMIN-only right is a new entry with `["ADMIN"]`. Add an entry only together with the code that checks it.
 */
export const PERMISSIONS = {
  "panel.access": ["VERIFIED", "ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export type Actor =
  | { kind: "user"; userId: string; role: Role }
  | { kind: "system"; name: "qstash" };

export type AuthorizationErrorCode = "UNAUTHORIZED" | "FORBIDDEN";

export class AuthorizationError extends Error {
  code: AuthorizationErrorCode;

  constructor(code: AuthorizationErrorCode, message: string) {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
  }
}

/** Throws unless the actor holds the permission. System actors hold every permission. */
export function authorize(
  actor: Actor | null,
  permission: Permission,
): asserts actor is Actor {
  if (!actor) {
    throw new AuthorizationError("UNAUTHORIZED", "Brak ważnej sesji");
  }
  if (actor.kind === "system") return;
  const allowed: readonly Role[] = PERMISSIONS[permission];
  if (!allowed.includes(actor.role)) {
    throw new AuthorizationError("FORBIDDEN", "Brak uprawnień");
  }
}
