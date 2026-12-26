import { json } from "../../../../lib/http";
import { requireAdmin } from "../../../../lib/require-admin";
import { getPostAnalytics } from "../../../../lib/analytics";
import type { PagesContext } from "../../../../lib/pages-env";

/**
 * GET /api/admin/analytics/post?postId=:id&days=:n
 *
 * Per-article analytics: all-time total views and a daily trend for the past N days.
 *
 * Query params:
 *   postId  string  Required. The Mudbase _id of the Post document.
 *   days    number  Optional. Number of trailing days for the trend. Defaults to 30.
 *
 * Response 200:
 * {
 *   postId: string,          // echoed back from the request
 *   totalViews: number,      // all-time view count for this post
 *   trend: [                 // one entry per calendar date in the range with at least one view
 *     { date: string, count: number },
 *     ...
 *   ]
 * }
 *
 * Dates with zero views are omitted. The dashboard fills gaps when drawing a continuous chart.
 */
export async function onRequestGet({ request, env }: PagesContext): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const searchParams = new URL(request.url).searchParams;
  const postId = searchParams.get("postId")?.trim() ?? "";
  if (!postId) {
    return json({ error: "postId is required" }, { status: 400 });
  }

  const daysRaw = searchParams.get("days");
  const days = daysRaw ? parseInt(daysRaw, 10) : 30;
  if (!Number.isFinite(days) || days < 1 || days > 365) {
    return json({ error: "days must be between 1 and 365" }, { status: 400 });
  }

  try {
    const stats = await getPostAnalytics(env, postId, days);
    return json(stats);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("MUDBASE_PAGEVIEWS_COLLECTION_ID")) {
      return json({ error: "Analytics collection not configured" }, { status: 503 });
    }
    console.error("[analytics] getPostAnalytics failed:", msg);
    return json({ error: "Failed to load analytics" }, { status: 500 });
  }
}
