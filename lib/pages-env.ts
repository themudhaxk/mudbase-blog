/**
 * Shape of the bindings the Cloudflare Pages Functions read. Names only: the values are set on
 * the Pages project (secrets) and are never written to the repository.
 */
export interface BlogEnv {
  BLOG_ADMIN_PASSWORD?: string;
  BLOG_ADMIN_SECRET?: string;
  MUDBASE_API_BASE?: string;
  MUDBASE_API_KEY?: string;
  MUDBASE_INTERNAL_API_KEY?: string;
  MUDBASE_PROJECT_ID?: string;
  MUDBASE_COLLECTION_ID?: string;
  MUDBASE_PAGEVIEWS_COLLECTION_ID?: string;
  MUDBASE_BUCKET_ID?: string;
}

/** The subset of the Pages Functions context this app uses. */
export interface PagesContext<P extends Record<string, string | string[]> = Record<string, string>> {
  request: Request;
  env: BlogEnv;
  params: P;
  /** Hands the request to the static asset layer. A Request argument serves that path instead. */
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
}
