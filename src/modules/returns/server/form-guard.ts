import "server-only";

import { createHash } from "node:crypto";
import { isInpostGlobalConfigured } from "@/server/env";
import { AppError } from "@/server/errors";
import { redis } from "@/server/redis";

/** The customer's form needs InPost for the code. Without the keys its pages and routes answer 404. */
export const isReturnFormOpen = isInpostGlobalConfigured;

const WINDOW_S = 15 * 60;

/** Tries in 15 minutes. Many customers can share one mobile IP address, so its limit is higher. */
const LIMITS = {
  order: { email: 5, ip: 30 },
  link: { email: 3, ip: 15 },
  openLink: { email: null, ip: 30 },
  submit: { email: null, ip: 30 },
} as const;

type FormUse = keyof typeof LIMITS;

/** No e-mail or IP address in Redis keys. */
const keyOf = (use: FormUse, kind: "email" | "ip", value: string) =>
  `returns:limit:${use}:${kind}:${createHash("sha256").update(value).digest("hex")}`;

/**
 * Counts one use of the customer's form and refuses with LIMIT above the limit, for this IP address and for the typed
 * e-mail. It counts before anything is searched, so the refusal does not tell whether the e-mail is known.
 */
export async function limitFormUse(
  use: FormUse,
  { headers, email }: { headers: Headers; email?: string },
): Promise<void> {
  const ip = clientIp(headers);
  const { email: perEmail, ip: perIp } = LIMITS[use];
  const counted = await Promise.all([
    ip ? countUse(keyOf(use, "ip", ip)).then((n) => n > perIp) : false,
    email && perEmail
      ? countUse(keyOf(use, "email", email)).then((n) => n > perEmail)
      : false,
  ]);
  if (counted.includes(true)) {
    throw new AppError("LIMIT", "Za dużo prób. Spróbuj ponownie za 15 minut.");
  }
}

/** After the right number and e-mail: somebody who knows both may open the order again. The IP address keeps its count. */
export async function clearFormUse(use: FormUse, email: string): Promise<void> {
  await redis.del(keyOf(use, "email", email));
}

async function countUse(key: string): Promise<number> {
  const [, count] = await redis
    .multi()
    .set(key, 0, { ex: WINDOW_S, nx: true })
    .incr(key)
    .exec<[unknown, number]>();
  return count;
}

/**
 * App Hosting puts the address in `x-fah-client-ip`. The first `x-forwarded-for` entry is a fallback that a client can
 * forge, so the limit per e-mail has to hold alone. Null without both: one shared counter would lock everybody out.
 */
function clientIp(headers: Headers): string | null {
  return (
    headers.get("x-fah-client-ip") ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    null
  );
}
