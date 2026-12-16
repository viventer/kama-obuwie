import { AppError } from "@/server/errors";

/** The body of a service that a later step of F1 K2 fills in. Goes away with the last one. */
export function notImplemented(name: string): never {
  throw new AppError("INVALID", `${name}: not implemented`);
}
