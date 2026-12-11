import { verifySignatureAppRouter } from "@upstash/qstash/nextjs";
import { NextRequest, NextResponse } from "next/server";
import { runAsSystem } from "@/server/auth/actor";
import { hasQstashSigningKeys } from "@/server/env";
import { withRedisCommandLog } from "@/server/redis";

type AppRouteHandler = (req: NextRequest) => Promise<Response>;
type PostHandler = (req: NextRequest | Request) => Promise<Response>;

export function qstashPostHandler(
  label: string,
  handler: AppRouteHandler,
): PostHandler {
  // `resolveHandler` checks the signature first (except local dev without keys), so the system actor may start here.
  const loggedHandler = (req: NextRequest | Request) =>
    runAsSystem("qstash", () =>
      withRedisCommandLog(label, () => handler(req as NextRequest)),
    );

  // Decided on the first request, so a build does not need the signing keys.
  let resolved: PostHandler | undefined;
  return (req) => {
    resolved ??= resolveHandler(label, loggedHandler);
    return resolved(req);
  };
}

function resolveHandler(
  label: string,
  loggedHandler: PostHandler,
): PostHandler {
  if (hasQstashSigningKeys()) {
    return verifySignatureAppRouter(loggedHandler);
  }

  // Brak kluczy podpisu: na produkcji fail-closed, lokalnie dopuszczamy bez weryfikacji.
  if (process.env.NODE_ENV === "production") {
    console.error(
      `[${label}] Brak QSTASH_CURRENT_SIGNING_KEY / QSTASH_NEXT_SIGNING_KEY - odrzucam żądanie`,
    );
    return async () =>
      NextResponse.json(
        { error: "QStash signature verification is not configured" },
        { status: 500 },
      );
  }

  console.warn(
    `[${label}] QStash signature verification disabled: missing QSTASH_CURRENT_SIGNING_KEY / QSTASH_NEXT_SIGNING_KEY`,
  );
  return loggedHandler;
}
