import { fetchLivePublishedPosts, findLivePost } from "../../lib/live-posts";
import { livePage, notFoundPage } from "../../lib/live-route";
import type { PagesContext } from "../../lib/pages-env";

/**
 * GET /posts/<slug>: decides the page from the live posts collection.
 *
 * - Published now: the built page for this slug, or the post shell when the build never saw it.
 * - Not published (a draft, an unpublished post, or an unknown slug): the site 404 page.
 * - CMS unreadable: the build's own response for the path, unchanged (the static fallback).
 */
export async function onRequestGet(context: PagesContext<{ slug: string }>): Promise<Response> {
  const posts = await fetchLivePublishedPosts(context.env);
  if (posts === null) return context.next();

  const post = findLivePost(posts, context.params.slug);
  if (!post) return notFoundPage(context);
  return livePage(context, "/posts/placeholder");
}
