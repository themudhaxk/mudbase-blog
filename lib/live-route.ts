import { LIVE_CACHE_CONTROL } from "./live-posts";
import type { PagesContext } from "./pages-env";

type Ctx = Pick<PagesContext, "request" | "next">;

function sameRequestTo(context: Ctx, path: string): Request {
  return new Request(new URL(path, context.request.url), {
    method: "GET",
    headers: context.request.headers,
  });
}

function withCacheControl(response: Response, status: number, body: BodyInit | null): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", LIVE_CACHE_CONTROL);
  return new Response(body, { status, headers });
}

/**
 * The page for a live route. When the build wrote a page for this exact path, that page is served
 * (its content is refreshed in the browser). When it did not (a post published after the last
 * build), the shell page is served instead, and the shell renders the content from the live read.
 */
export async function livePage(context: Ctx, shellPath: string): Promise<Response> {
  let asset = await context.next();
  if (asset.status === 404) {
    asset = await context.next(sameRequestTo(context, shellPath));
  }
  return withCacheControl(asset, asset.status, asset.body);
}

/** The site's own 404 page, with a 404 status and the live cache rule. */
export async function notFoundPage(context: Ctx): Promise<Response> {
  const page = await context.next(sameRequestTo(context, "/404.html"));
  return withCacheControl(page, 404, page.ok ? page.body : "Not found");
}
