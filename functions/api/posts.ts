import { json } from "../../lib/http";
import { fetchLivePublishedPosts, LIVE_CACHE_CONTROL, postsInCategory } from "../../lib/live-posts";
import { toListPost } from "../../lib/post-model";
import type { PagesContext } from "../../lib/pages-env";

/**
 * GET /api/posts[?category=<name>]: the published posts in list shape (no bodies), newest first.
 * The list pages call this in the browser so a publish, edit or unpublish shows without a rebuild.
 */
export async function onRequestGet({ request, env }: PagesContext): Promise<Response> {
  const posts = await fetchLivePublishedPosts(env);
  if (posts === null) {
    return json({ error: "Posts are unavailable right now." }, { status: 503 });
  }
  const category = new URL(request.url).searchParams.get("category");
  const selected = category ? postsInCategory(posts, category) : posts;
  return json({ posts: selected.map(toListPost) }, { headers: { "Cache-Control": LIVE_CACHE_CONTROL } });
}
