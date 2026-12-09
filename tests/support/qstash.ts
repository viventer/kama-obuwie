import { createHash, randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import type { NextRequest } from "next/server";
import { buildRequest } from "./route";

export interface SignedQstashOptions {
  /** Domyślnie QSTASH_CURRENT_SIGNING_KEY z env/int.ts. Inny klucz = podpis nieprawidłowy (test B2). */
  signingKey?: string;
  /** Wartość `sub` (URL wiadomości). Domyślnie `url`. */
  subject?: string;
  /** Przesunięcie `exp` względem teraz, w sekundach (ujemne = wygasły podpis). */
  expiresInSeconds?: number;
  headers?: Record<string, string>;
}

/** Żądanie POST z prawdziwym podpisem HS256 w `Upstash-Signature` (claimy jak w QStash: iss, sub, body=sha256 base64url). */
export async function signedQstashRequest(
  url: string,
  body: unknown = {},
  options: SignedQstashOptions = {},
): Promise<NextRequest> {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const key = options.signingKey ?? process.env.QSTASH_CURRENT_SIGNING_KEY;
  if (!key) throw new Error("QSTASH_CURRENT_SIGNING_KEY nieustawione (brak env/int.ts?)");
  const now = Math.floor(Date.now() / 1000);
  const signature = await new SignJWT({ body: createHash("sha256").update(raw).digest("base64url") })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("Upstash")
    .setSubject(options.subject ?? url)
    .setIssuedAt(now)
    .setNotBefore(now)
    .setExpirationTime(now + (options.expiresInSeconds ?? 300))
    .setJti(randomUUID())
    .sign(new TextEncoder().encode(key));
  const { pathname, search } = new URL(url);
  return buildRequest({
    method: "POST",
    path: `${pathname}${search}`,
    body: raw,
    headers: { "content-type": "application/json", "upstash-signature": signature, ...options.headers },
  });
}
