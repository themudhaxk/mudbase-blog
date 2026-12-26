import { json } from "../../../lib/http";
import { fetchLivePublishedPosts, findLivePost, LIVE_CACHE_CONTROL } from "../../../lib/live-posts";
import type { PagesContext } from "../../../lib/pages-env";

/**
 * GET /api/posts/<slug>: one published post with its body. 404 when the post is not published,
 * 503 when the CMS cannot be read (the page keeps what it already shows).
 */
export async function onRequestGet({ env, params }: PagesContext<{ slug: string }>): Promise<Response> {
  const posts = await fetchLivePublishedPosts(env);
  if (posts === null) return json({ error: "Posts are unavailable right now." }, { status: 503 });

  const post = findLivePost(posts, params.slug);
  if (!post) {
    return json({ error: "Post not found" }, { status: 404, headers: { "Cache-Control": LIVE_CACHE_CONTROL } });
  }
  return json({ post }, { headers: { "Cache-Control": LIVE_CACHE_CONTROL } });
}
