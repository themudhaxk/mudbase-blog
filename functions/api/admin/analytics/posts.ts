import { json } from "../../../../lib/http";
import { requireAdmin } from "../../../../lib/require-admin";
import { getAllPostsAnalytics } from "../../../../lib/analytics";
import type { PagesContext } from "../../../../lib/pages-env";

/**
 * GET /api/admin/analytics/posts
 *
 * Per-post totals and 30-day trends for every post with pageviews, in one response. The analytics
 * page joins this against the post list. (New in the static-export port: the old page computed
 * this on the server during render, and there was no HTTP route for it.)
 *
 * Response 200: { perPost: [{ postId, totalViews, trend30d: [{ date, count }] }] }
 */
export async function onRequestGet({ request, env }: PagesContext): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  try {
    return json({ perPost: await getAllPostsAnalytics(env) });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("MUDBASE_PAGEVIEWS_COLLECTION_ID")) {
      return json({ error: "Analytics collection not configured" }, { status: 503 });
    }
    console.error("[analytics] getAllPostsAnalytics failed:", msg);
    return json({ error: "Failed to load analytics" }, { status: 500 });
  }
}
