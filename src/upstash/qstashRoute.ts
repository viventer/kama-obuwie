import { verifySignatureAppRouter } from "@upstash/qstash/nextjs";
import { NextRequest, NextResponse } from "next/server";
import { runAsSystem } from "@/server/auth/actor";
import { withRedisCommandLog } from "./redis";

type AppRouteHandler = (req: NextRequest) => Promise<Response>;

export function qstashPostHandler(
  label: string,
  handler: AppRouteHandler,
): (req: NextRequest | Request) => Promise<Response> {
  // Every return below that uses this handler checks the signature first (except local dev without keys), so the system
  // actor may start here.
  const loggedHandler = (req: NextRequest | Request) =>
    runAsSystem("qstash", () =>
      withRedisCommandLog(label, () => handler(req as NextRequest)),
    );

  if (
    process.env.QSTASH_CURRENT_SIGNING_KEY &&
    process.env.QSTASH_NEXT_SIGNING_KEY
  ) {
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
