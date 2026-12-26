import { empty, withSecurityHeaders } from "../../lib/http";
import type { PagesContext } from "../../lib/pages-env";

/**
 * Serves the /_next/image URLs that lib/image-loader.ts emits.
 *
 * The Vercel build resized and converted every cover. Pages has no optimiser, so this proxies the
 * source file unchanged (same content type, no resize). The allowed sources are the same hosts
 * next.config.ts listed under images.remotePatterns, so the proxy is no more open than before.
 */

/**
 * Checked on the parsed URL, not the raw string, so a `..` segment cannot step out of the allowed
 * path after normalisation (for example https://api.mudbase.dev/api/files/../../admin).
 */
function isAllowedRemote(u: URL): boolean {
  if (u.protocol !== "https:" || u.username || u.password) return false;
  if (u.hostname === "api.mudbase.dev") return u.pathname.startsWith("/api/files/");
  return [".r2.dev", ".cloudflarestorage.com"].some(
    (suffix) => u.hostname.endsWith(suffix) && u.hostname.length > suffix.length,
  );
}

/** Edge cache for the upstream fetch. The response itself matches the Vercel build (max-age=0). */
const CACHE_SECONDS = 60 * 60 * 24 * 30;

export async function onRequestGet({ request }: PagesContext): Promise<Response> {
  const requestUrl = new URL(request.url);
  const src = requestUrl.searchParams.get("url") ?? "";

  let target: URL;
  if (src.startsWith("/") && !src.startsWith("//")) {
    // Same-origin static file, for example /default-cover.png. Gated and API paths are refused so
    // the proxy cannot be used to fetch admin pages or functions through a cover URL.
    if (/^\/(api|admin|_)/.test(src)) return empty(400);
    target = new URL(src, requestUrl.origin);
  } else {
    try {
      target = new URL(src);
    } catch {
      return empty(400);
    }
    if (!isAllowedRemote(target)) return empty(400);
  }

  // `cf` is the Cloudflare fetch option (edge cache); it is not in the DOM RequestInit type.
  const cfInit = { cf: { cacheEverything: true, cacheTtl: CACHE_SECONDS } } as RequestInit;
  const upstream = await fetch(target.toString(), cfInit);
  if (!upstream.ok) return empty(upstream.status === 404 ? 404 : 502);

  const headers = withSecurityHeaders({
    "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
    "Cache-Control": "public, max-age=0, must-revalidate",
    "Access-Control-Allow-Origin": "*",
    "Content-Security-Policy": "script-src 'none'; frame-src 'none'; sandbox;",
    Vary: "Accept",
    "Content-Disposition": `attachment; filename="${(target.pathname.split("/").pop() || "image").replace(/"/g, "")}"`,
  });
  return new Response(upstream.body, { status: 200, headers });
}
