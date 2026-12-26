import { sortByPublishedDesc, type Post } from "./post-model";

export {
  DEFAULT_COVER_IMAGE,
  FEATURED_SLUGS,
  coverImageFor,
  pickFeaturedPost,
  readingTimeMinutes,
  sortByPublishedDesc,
  toListPost,
} from "./post-model";
export type { Post } from "./post-model";

const API_BASE = "https://api.mudbase.dev";
const PROJECT_ID = process.env.MUDBASE_PROJECT_ID ?? "6a8b001ccd3ed654823a5732";
const COLLECTION_ID = process.env.MUDBASE_COLLECTION_ID ?? "6a8b005ccd3ed654823a5743";

interface MudbaseListResponse<T> {
  data?: T[];
  items?: T[];
  documents?: T[];
}

function dataUrl(): string {
  return `${API_BASE}/api/data/projects/${PROJECT_ID}/collections/${COLLECTION_ID}/data`;
}

function extractList<T>(json: MudbaseListResponse<T>): T[] {
  return json.data ?? json.items ?? json.documents ?? [];
}

/** Total retry attempts after the initial fetch (3 attempts total: 1 initial + 2 retries). */
const FETCH_RETRIES = 2;
/** Base delay in ms for exponential backoff; attempt n waits n * RETRY_BASE_MS before retrying. */
const RETRY_BASE_MS = 500;

function retryDelay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetches all published posts from the API with retry and graceful degradation. Used by the static
 * build only; the Pages Functions read the CMS at request time through lib/live-posts.ts.
 *
 * Up to FETCH_RETRIES retries are attempted with linear backoff on any non-2xx response or
 * network error. If all attempts fail, an empty array is returned and the error is logged to
 * stderr so callers always get a renderable result rather than a hard server error.
 */
export async function getPublishedPosts(): Promise<Post[]> {
  const filter = encodeURIComponent(JSON.stringify({ status: "published" }));
  const url = `${dataUrl()}?filter=${filter}&limit=100&sort=-publishedAt`;

  let lastStatus = 0;

  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt++) {
    if (attempt > 0) {
      await retryDelay(RETRY_BASE_MS * attempt);
    }
    try {
      const res = await fetch(url, { next: { revalidate: 86400, tags: ['posts'] } });
      if (!res.ok) {
        lastStatus = res.status;
        continue;
      }
      const json = (await res.json()) as MudbaseListResponse<Post>;
      return sortByPublishedDesc(extractList(json));
    } catch {
      // network error or response parse failure; will retry if attempts remain
    }
  }

  console.error(
    `[mudbase] getPublishedPosts: all ${FETCH_RETRIES + 1} attempts failed` +
      (lastStatus ? ` (last HTTP ${lastStatus})` : ""),
  );
  return [];
}

export async function getPostBySlug(slug: string): Promise<Post | null> {
  const posts = await getPublishedPosts();
  return posts.find((post) => post.slug === slug) ?? null;
}

export async function getPostsByCategory(category: string): Promise<Post[]> {
  const posts = await getPublishedPosts();
  return posts.filter((post) => post.category === category);
}

/**
 * The distinct categories, sorted for a stable render, for the header's category navigation.
 * Derived from the live posts rather than hard-coded so the nav can never advertise a category the
 * content doesn't carry (or miss one it does).
 */
export async function getCategories(): Promise<string[]> {
  const posts = await getPublishedPosts();
  return Array.from(new Set(posts.map((post) => post.category))).sort((a, b) =>
    a.localeCompare(b),
  );
}
