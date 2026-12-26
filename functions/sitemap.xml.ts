import { fetchLivePublishedPosts, LIVE_CACHE_CONTROL } from "../lib/live-posts";
import { withSecurityHeaders } from "../lib/http";
import { buildSitemapXml } from "../lib/sitemap-xml";
import type { PagesContext } from "../lib/pages-env";

/**
 * GET /sitemap.xml, built from the live published posts so a new or unpublished post is listed or
 * dropped without a rebuild. If the CMS cannot be read, the build's sitemap is served unchanged.
 */
export async function onRequestGet(context: PagesContext): Promise<Response> {
  const posts = await fetchLivePublishedPosts(context.env);
  if (posts === null) return context.next();

  const headers = withSecurityHeaders({
    "Content-Type": "application/xml",
    "Content-Disposition": 'inline; filename="sitemap.xml"',
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": LIVE_CACHE_CONTROL,
  });
  return new Response(buildSitemapXml(posts), { status: 200, headers });
}
