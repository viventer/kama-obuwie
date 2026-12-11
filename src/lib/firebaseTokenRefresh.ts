import { publicEnv } from "@/lib/public-env";

export type FirebaseRefreshTokenResponse = {
  access_token: string;
  expires_in: string;
  token_type: string;
  refresh_token: string;
  id_token: string;
  user_id: string;
  project_id?: string;
};

// Tests (Auth emulator) only: the variable is never set in production, and it is
// ignored when NEXT_PUBLIC_NODE_ENV is "production".
function secureTokenBaseUrl(): string {
  const emulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (emulatorHost && publicEnv.nodeEnv !== "production") {
    return `http://${emulatorHost}/securetoken.googleapis.com`;
  }
  return "https://securetoken.googleapis.com";
}

export async function refreshFirebaseIdToken(refreshToken: string) {
  const apiKey = publicEnv.firebase.apiKey;
  if (!apiKey) {
    throw new Error("Missing NEXT_PUBLIC_FIREBASE_API_KEY");
  }
  if (!refreshToken) {
    throw new Error("Missing refreshToken");
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });

  const res = await fetch(
    `${secureTokenBaseUrl()}/v1/token?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      cache: "no-store",
    },
  );

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Failed to refresh token: ${res.status} ${text}`);
  }

  const data = (await res.json()) as FirebaseRefreshTokenResponse;
  if (!data?.id_token || !data?.refresh_token) {
    throw new Error("Invalid refresh token response");
  }

  return data;
}
