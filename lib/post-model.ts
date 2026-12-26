/**
 * The post shape and the pure helpers over it. No environment access and no fetching, so this
 * module is safe in the static build, in client components and in the Pages Functions (workerd).
 * lib/mudbase.ts re-exports everything here for the build-time readers.
 */

export interface Post {
  /** Mudbase returns Mongo's `_id`; there is no `id` alias on the wire. */
  _id: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  /** Set by toListPost so list views can drop `body` from the client payload. */
  readingMinutes?: number;
  coverImage: string;
  category: string;
  author: string;
  status: string;
  publishedAt: string;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Fallback cover, used when a post has no coverImage of its own. Without this a missing cover
 * is passed straight to next/image, whose `src` is required: an empty value throws at render
 * and takes the whole post page (and any listing that includes the post) down. Every render
 * path resolves its cover through coverImageFor() so a coverless post degrades to a branded
 * placeholder instead of a broken page. Lives in public/, so it is a plain same-origin asset.
 */
export const DEFAULT_COVER_IMAGE = "/default-cover.png";

/** The cover to render for a post: its own image if set, otherwise the branded fallback. */
export function coverImageFor(post: Pick<Post, "coverImage">): string {
  const cover = post.coverImage?.trim();
  return cover ? cover : DEFAULT_COVER_IMAGE;
}

/**
 * Curated lead slot for the home page, highest priority first.
 *
 * The CMS schema has no `featured` field, so rather than force a schema change we pin the featured
 * card to a hand-picked post instead of whatever happens to be newest. Update this list to re-point
 * the lead slot. If none of these slugs are currently published, `pickFeaturedPost` falls back to
 * the most recent post.
 *
 * The lead is currently the "Best Supabase alternatives" guide - a high-value evergreen SEO piece
 * we want to greet every visitor, ahead of the customer-outcome stories that back it up.
 */
export const FEATURED_SLUGS = [
  "best-supabase-alternatives-in-2026",
  "viteg-shipped-to-the-app-stores-on-mudbase",
  "greatmindsng-consolidating-onto-mudbase",
] as const;

/** Resolve the curated featured post, falling back to the newest post when none are published. */
export function pickFeaturedPost(posts: Post[]): Post | undefined {
  for (const slug of FEATURED_SLUGS) {
    const match = posts.find((post) => post.slug === slug);
    if (match) return match;
  }
  return posts[0];
}

/** Words-per-minute used to estimate reading time from a post body. */
const WORDS_PER_MINUTE = 225;

/**
 * Estimate reading time in whole minutes from a post's markdown body. The CMS stores no reading
 * time, so we compute it from word count; markdown syntax is a small, consistent overcount that
 * washes out at this granularity. Always at least 1 minute.
 */
export function readingTimeMinutes(body: string): number {
  const words = (body ?? "").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/**
 * Listing-page shape: the markdown body is replaced by a precomputed reading time. The home page
 * hands its posts to a client component, and every post body in that payload ships inline in the
 * HTML, so the body is dropped before it crosses the server/client boundary.
 */
export function toListPost(post: Post): Post {
  return { ...post, body: "", readingMinutes: readingTimeMinutes(post.body) };
}

/** Newest first by publishedAt, the order every listing uses. */
export function sortByPublishedDesc(posts: Post[]): Post[] {
  return posts.slice().sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
}
