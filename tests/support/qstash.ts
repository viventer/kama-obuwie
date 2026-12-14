import { createHash, createHmac, randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { buildRequest } from "./route";

const encode = (value: unknown): string =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * POST signed like QStash does: HS256 JWT in `Upstash-Signature` with a body hash claim. A different `signingKey` makes
 * the signature wrong. `delivery` adds the headers QStash sends with every delivery of one message.
 */
export function signedQstashRequest(
  url: string,
  body: unknown,
  signingKey: string = process.env.QSTASH_CURRENT_SIGNING_KEY ?? "",
  delivery?: { messageId: string; retried: number },
): NextRequest {
  const raw = JSON.stringify(body);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = [
    encode({ alg: "HS256", typ: "JWT" }),
    encode({
      iss: "Upstash",
      sub: url,
      iat: now,
      nbf: now,
      exp: now + 300,
      jti: randomUUID(),
      body: createHash("sha256").update(raw).digest("base64url"),
    }),
  ].join(".");
  const signature = createHmac("sha256", signingKey)
    .update(unsigned)
    .digest("base64url");
  const { pathname, search } = new URL(url);
  return buildRequest({
    method: "POST",
    path: `${pathname}${search}`,
    body: raw,
    headers: {
      "content-type": "application/json",
      "upstash-signature": `${unsigned}.${signature}`,
      ...(delivery
        ? {
            "upstash-message-id": delivery.messageId,
            "upstash-retried": String(delivery.retried),
          }
        : {}),
    },
  });
}
