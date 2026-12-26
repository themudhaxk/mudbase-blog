import { ADMIN_COOKIE, verifySessionToken } from "./admin-auth";
import { json } from "./http";
import type { BlogEnv } from "./pages-env";

/** Reads one cookie value from a request's Cookie header. */
export function readCookie(request: Request, name: string): string | undefined {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

/**
 * Guard for every admin function.
 *
 * The /admin pages are gated by functions/_middleware.ts, but that is a redirect for a nicer
 * experience, not the authorization boundary: each /api/admin function re-checks the session,
 * so a routing change cannot expose a write endpoint.
 *
 * @returns a 401 response when unauthenticated, or null to proceed.
 */
export async function requireAdmin(request: Request, env: BlogEnv): Promise<Response | null> {
  if (await verifySessionToken(readCookie(request, ADMIN_COOKIE), env.BLOG_ADMIN_SECRET)) return null;
  return json({ error: "Not authenticated" }, { status: 401 });
}
