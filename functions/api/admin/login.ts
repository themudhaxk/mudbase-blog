import { SESSION_MAX_AGE_SECONDS, createSessionToken, passwordMatches, sessionSetCookie } from "../../../lib/admin-auth";
import { json } from "../../../lib/http";
import { checkThrottle, clearFailures, clientIp, failureDelayMs, recordFailure } from "../../../lib/login-throttle";
import type { PagesContext } from "../../../lib/pages-env";

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Rejects with a deliberately vague message: naming the reason would confirm valid passwords,
 * and distinguishing "wrong password" from "no password configured" tells an attacker whether
 * the surface is live.
 */
export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const ip = clientIp(request.headers);

  const throttle = await checkThrottle(env, ip);
  if (throttle.blocked) {
    return json(
      { error: "Too many failed attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(throttle.retryAfterSeconds) } },
    );
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: string };
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return json({ error: "Invalid request" }, { status: 400 });
  }

  if (!env.BLOG_ADMIN_PASSWORD || !env.BLOG_ADMIN_SECRET) {
    return json({ error: "Admin is not configured on this deployment." }, { status: 503 });
  }

  if (!(await passwordMatches(password, env.BLOG_ADMIN_PASSWORD))) {
    const state = await recordFailure(env, ip);
    // Slows scripted guessing well before the lockout threshold is reached.
    await sleep(failureDelayMs(state.failures));
    if (state.blocked) {
      return json(
        { error: "Too many failed attempts. Try again later." },
        { status: 429, headers: { "Retry-After": String(state.retryAfterSeconds) } },
      );
    }
    return json({ error: "Incorrect password" }, { status: 401 });
  }

  await clearFailures(env, ip);
  const res = json({ ok: true });
  const secure = new URL(request.url).protocol === "https:";
  res.headers.append(
    "Set-Cookie",
    sessionSetCookie(await createSessionToken(env.BLOG_ADMIN_SECRET), SESSION_MAX_AGE_SECONDS, secure),
  );
  return res;
}
