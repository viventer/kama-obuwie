import { getQstashEnv } from "@/server/env";

// Base URL that QStash uses to call this app's workers. In production it is the
// public URL. In a local dev stack QStash runs in Docker and reaches the app over
// the Compose network, so INTERNAL_BASE_URL points at the app container instead.
export function getInternalBaseUrl(): string {
  const { INTERNAL_BASE_URL, NEXT_PUBLIC_BASE_URL } = getQstashEnv();
  return INTERNAL_BASE_URL ?? NEXT_PUBLIC_BASE_URL;
}
