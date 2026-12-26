/**
 * Response helpers for the Pages Functions. The security headers match public/_headers, which
 * Pages applies to static files only, so every function response carries them too.
 */

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
};

/** A Headers object holding `extra` plus the security headers. */
export function withSecurityHeaders(extra: HeadersInit = {}): Headers {
  const headers = new Headers(extra);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return headers;
}

/** JSON response with the security headers applied. */
export function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = withSecurityHeaders(init.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { ...init, headers });
}

/** Empty response with the security headers applied. */
export function empty(status: number, headers: HeadersInit = {}): Response {
  return new Response(null, { status, headers: withSecurityHeaders(headers) });
}
