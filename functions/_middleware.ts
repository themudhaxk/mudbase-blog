import { ADMIN_COOKIE, verifySessionToken } from "../lib/admin-auth";
import { readCookie } from "../lib/require-admin";
import type { PagesContext } from "../lib/pages-env";

/**
 * Keeps unauthenticated visitors out of the admin pages.
 *
 * Same rule the Next middleware enforced: every /admin path except /admin/login redirects to the
 * login page without a valid session cookie. This is a redirect for a nicer experience, not the
 * authorization boundary - each /api/admin function re-checks the session itself.
 */
/**
 * Deploy configuration files that Pages reads from the upload root. They are not site content, so
 * they are never answered, even though they sit in the output folder.
 */
const NOT_PUBLIC = new Set(["/_headers", "/_redirects"]);

export async function onRequest(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const { pathname, search } = url;
  if (NOT_PUBLIC.has(pathname)) return new Response("Not found", { status: 404 });
  const isAdminPage = pathname === "/admin" || pathname.startsWith("/admin/");
  if (!isAdminPage || pathname === "/admin/login") return context.next();

  const token = readCookie(context.request, ADMIN_COOKIE);
  if (await verifySessionToken(token, context.env.BLOG_ADMIN_SECRET)) return context.next();

  const login = new URL("/admin/login", url);
  login.search = `?next=${encodeURIComponent(pathname + search)}`;
  return Response.redirect(login.toString(), 307);
}
