import { createServer } from "node:http";

export interface AllegroOAuthFake {
  url: string;
  /** Query of every token request, in order. */
  tokenRequests: URLSearchParams[];
  /** The one refresh token Allegro accepts; each refresh replaces it. */
  refreshToken: string;
  close(): Promise<void>;
}

/** Local stand-in for Allegro's token endpoint and `/me`: refresh tokens are single use and a refusal quotes the token. */
export async function startAllegroOAuthFake(
  login: string,
): Promise<AllegroOAuthFake> {
  const fake: AllegroOAuthFake = {
    url: "",
    tokenRequests: [],
    refreshToken: "refresh-0",
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://fake");
    const send = (status: number, body: object) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (url.pathname === "/me") return send(200, { login });
    if (url.pathname !== "/auth/oauth/token") return send(404, {});

    fake.tokenRequests.push(url.searchParams);
    const refreshToken = url.searchParams.get("refresh_token");
    if (refreshToken && refreshToken !== fake.refreshToken) {
      return send(400, {
        error: "invalid_grant",
        error_description: `Invalid refresh token: ${refreshToken}`,
      });
    }
    const turn = fake.tokenRequests.length;
    fake.refreshToken = `refresh-${turn}`;
    return send(200, {
      access_token: `access-${turn}`,
      refresh_token: fake.refreshToken,
      expires_in: 43_199,
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  fake.url = `http://127.0.0.1:${address.port}`;
  return fake;
}
