import { type NextRequest, NextResponse } from "next/server";

/**
 * Convenience redirect: a visitor without the session cookie goes straight to
 * the login screen. It only checks that the cookie exists (no Redis, no
 * Firebase), so it is not access control. Pages check access themselves with
 * `requirePageUser`, and actions and routes with their own session checks.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.get("sessionId")?.value) return NextResponse.next();

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/admin-auth/login";
  loginUrl.search = "";
  return NextResponse.redirect(loginUrl);
}

// `:path*` also matches `/admin-panel` itself. The store and `/api/*` never
// reach the proxy.
export const config = {
  matcher: ["/admin-panel/:path*"],
};
