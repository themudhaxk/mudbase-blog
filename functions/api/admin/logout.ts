import { sessionSetCookie } from "../../../lib/admin-auth";
import { json } from "../../../lib/http";
import type { PagesContext } from "../../../lib/pages-env";

export async function onRequestPost({ request }: PagesContext): Promise<Response> {
  const res = json({ ok: true });
  // Max-Age 0 expires it immediately; the other attributes must match the login cookie or some
  // browsers keep the original cookie alongside the expired one.
  const secure = new URL(request.url).protocol === "https:";
  res.headers.append("Set-Cookie", sessionSetCookie("", 0, secure));
  return res;
}
