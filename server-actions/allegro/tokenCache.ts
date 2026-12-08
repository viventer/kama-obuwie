// Współdzielony stan cache tokenów Allegro (in-memory).
// Celowo poza plikiem "use server" - dzięki temu invalidacja cache może być
// wywoływana wewnętrznie (np. z handleAllegroApiError w workerach QStash bez sesji)
// bez wystawiania jej jako publicznej server action.

export type AllegroAccount = "AL1" | "AL2";

export type AllegroTokens = {
  AL1: string;
  AL2: string;
};

export type TokenCache = AllegroTokens & {
  expiresAt: number;
};

export type RefreshTokens = Partial<
  Record<AllegroAccount, { refreshToken?: string }>
>;

export const allegroTokenState: {
  tokens: TokenCache | null;
  refreshTokens: RefreshTokens | null;
} = {
  tokens: null,
  refreshTokens: null,
};

export function invalidateAllegroTokenCacheInternal(): void {
  allegroTokenState.tokens = null;
  allegroTokenState.refreshTokens = null;
}
