// In-memory cache of the Allegro access token. Not "server-only" while client components still import errorHandlers.ts.

export type AllegroAccount = "AL1";

export type AllegroTokens = {
  AL1: string;
};

export type TokenCache = AllegroTokens & {
  expiresAt: number;
};

export const allegroTokenState: {
  tokens: TokenCache | null;
} = {
  tokens: null,
};

export function invalidateAllegroTokenCacheInternal(): void {
  allegroTokenState.tokens = null;
}
