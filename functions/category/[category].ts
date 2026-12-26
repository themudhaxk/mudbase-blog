import { fetchLivePublishedPosts, postsInCategory } from "../../lib/live-posts";
import { livePage, notFoundPage } from "../../lib/live-route";
import type { PagesContext } from "../../lib/pages-env";

/**
 * GET /category/<name>: a category exists while at least one published post carries it.
 *
 * - Exists: the built page for this category, or the category shell when the build never saw it.
 * - Otherwise: the site 404 page.
 * - CMS unreadable: the build's own response for the path (the static fallback).
 */
export async function onRequestGet(context: PagesContext<{ category: string }>): Promise<Response> {
  const posts = await fetchLivePublishedPosts(context.env);
  if (posts === null) return context.next();

  if (postsInCategory(posts, context.params.category).length === 0) return notFoundPage(context);
  return livePage(context, "/category/placeholder");
}
