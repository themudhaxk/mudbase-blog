/**
 * Request-time reads of the posts collection, used by the Pages Functions so a publish, edit or
 * unpublish shows on the site without a rebuild.
 *
 * The read is anonymous, the same as the build's: the collection's permission grant returns only
 * published documents, and isPublished() checks it again so a draft can never leak through a
 * permission change. The response is cached at the edge for LIVE_CACHE_SECONDS, which bounds how
 * stale a change can look.
 *
 * Nothing here imports lib/mudbase.ts: that module reads process.env at load time, which does not
 * exist in the Workers runtime.
 */

import { sortByPublishedDesc, type Post } from "./post-model";
import type { BlogEnv } from "./pages-env";

const DEFAULT_API_BASE = "https://api.mudbase.dev";
const DEFAULT_PROJECT_ID = "6a8b001ccd3ed654823a5732";
const DEFAULT_COLLECTION_ID = "6a8b005ccd3ed654823a5743";

/** Edge reuse of a CMS read, and the s-maxage on the pages and APIs built from it. */
export const LIVE_CACHE_SECONDS = 60;
/** Extra window in which an expired copy may still be served while it refreshes. */
export const LIVE_STALE_SECONDS = 30;

/** Cache-Control for responses built from live data. */
export const LIVE_CACHE_CONTROL = `public, s-maxage=${LIVE_CACHE_SECONDS}, stale-while-revalidate=${LIVE_STALE_SECONDS}`;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function isPublished(post: Pick<Post, "status">): boolean {
  return post.status === "published";
}

/**
 * Every published post, newest first. Returns null when the CMS cannot be read, so the caller can
 * fall back to the build. An empty array is a real answer (no published posts), not a failure.
 */
export async function fetchLivePublishedPosts(
  env: BlogEnv,
  fetchImpl: FetchLike = (input, init) => fetch(input, init),
): Promise<Post[] | null> {
  const base = env.MUDBASE_API_BASE ?? DEFAULT_API_BASE;
  const project = env.MUDBASE_PROJECT_ID ?? DEFAULT_PROJECT_ID;
  const collection = env.MUDBASE_COLLECTION_ID ?? DEFAULT_COLLECTION_ID;
  const filter = encodeURIComponent(JSON.stringify({ status: "published" }));
  const url = `${base}/api/data/projects/${project}/collections/${collection}/data?filter=${filter}&limit=100&sort=-publishedAt`;

  try {
    // `cf` is the Cloudflare fetch option that caches the CMS response at the edge. It is not in the
    // DOM RequestInit type.
    const init = { cf: { cacheTtl: LIVE_CACHE_SECONDS, cacheEverything: true } } as RequestInit;
    const res = await fetchImpl(url, init);
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: unknown; items?: unknown; documents?: unknown };
    const list = json.data ?? json.items ?? json.documents ?? [];
    if (!Array.isArray(list)) return null;
    return sortByPublishedDesc((list as Post[]).filter(isPublished));
  } catch {
    return null;
  }
}

/** The published post with this slug, or undefined. */
export function findLivePost(posts: Post[], slug: string): Post | undefined {
  return posts.find((post) => post.slug === slug);
}

/** Posts in a category, matched case-insensitively as the URLs are lowercase. */
export function postsInCategory(posts: Post[], category: string): Post[] {
  const wanted = category.toLowerCase();
  return posts.filter((post) => post.category.toLowerCase() === wanted);
}
