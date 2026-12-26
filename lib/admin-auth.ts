/**
 * Session handling for the blog admin.
 *
 * Deliberately small: this gates one internal author surface, not a user system. There is one
 * shared password, and a successful login mints a signed, expiring cookie. No user records, no
 * password database, nothing to leak beyond the one secret already in the environment.
 *
 * Built on Web Crypto rather than node:crypto because the admin runs on Cloudflare Pages
 * Functions (Workers runtime), where the Node module is unavailable. That is what makes every
 * function here async.
 *
 * Everything is server-only. `BLOG_ADMIN_PASSWORD` and `BLOG_ADMIN_SECRET` are Pages secrets read
 * from the function environment. They must never reach the browser bundle.
 */

export const ADMIN_COOKIE = "mb-blog-admin";

/** Sessions expire so a stolen or forgotten cookie stops working on its own. */
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
export const SESSION_MAX_AGE_SECONDS = SESSION_TTL_MS / 1000;

const encoder = new TextEncoder();

function requireSecret(s: string | undefined): string {
  if (!s || s.length < 16) {
    // Failing loudly beats signing sessions with a weak or absent key: an empty secret would
    // make every token forgeable by anyone who guesses the payload format.
    throw new Error("BLOG_ADMIN_SECRET must be set to at least 16 characters");
  }
  return s;
}

async function hmacKey(rawKey: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(rawKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sign(payload: string, secret: string): Promise<string> {
  const key = await hmacKey(requireSecret(secret));
  return toHex(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

/**
 * Compare two strings without leaking their contents through timing.
 *
 * Both sides are HMAC'd first so the comparison always runs over equal-length digests -
 * comparing the raw values would make length itself an oracle.
 */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const key = await hmacKey("constant-time-compare");
  const [ah, bh] = await Promise.all([
    crypto.subtle.sign("HMAC", key, encoder.encode(a)),
    crypto.subtle.sign("HMAC", key, encoder.encode(b)),
  ]);
  const av = new Uint8Array(ah);
  const bv = new Uint8Array(bh);
  let diff = av.length ^ bv.length;
  for (let i = 0; i < av.length; i += 1) diff |= av[i] ^ bv[i];
  return diff === 0;
}

/** True when the supplied password matches the configured one. */
export async function passwordMatches(supplied: string, expected: string | undefined): Promise<boolean> {
  if (!expected) return false;
  return safeEqual(supplied, expected);
}

/** Mint a session token: `<expiry>.<nonce>.<hmac>`. */
export async function createSessionToken(secret: string): Promise<string> {
  const expires = Date.now() + SESSION_TTL_MS;
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(12)).buffer);
  const payload = `${expires}.${nonce}`;
  return `${payload}.${await sign(payload, secret)}`;
}

/** Verify a session token's signature and expiry. */
export async function verifySessionToken(token: string | undefined, secret: string | undefined): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expiresRaw, nonce, mac] = parts;

  let expectedMac: string;
  try {
    expectedMac = await sign(`${expiresRaw}.${nonce}`, secret ?? "");
  } catch {
    return false; // misconfigured secret - refuse rather than accept
  }
  if (!(await safeEqual(mac, expectedMac))) return false;

  const expires = Number(expiresRaw);
  return Number.isFinite(expires) && expires > Date.now();
}

/**
 * Set-Cookie value for the session. httpOnly keeps it unreadable from JavaScript, so an XSS
 * cannot lift the session. Secure is set whenever the request came over https.
 */
export function sessionSetCookie(value: string, maxAgeSeconds: number, secure: boolean): string {
  return [
    `${ADMIN_COOKIE}=${value}`,
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}
