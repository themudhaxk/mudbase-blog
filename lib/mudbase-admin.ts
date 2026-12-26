import type { Post } from "@/lib/mudbase";
import type { BlogEnv } from "@/lib/pages-env";

/**
 * Server-only write access to the posts collection.
 *
 * The API key lives here and nowhere else. Every mutation goes through a Pages Function that
 * calls into this module, so the key is never serialised to the browser - a blog admin that
 * shipped a write-capable Mudbase key to the client would hand every visitor the ability to
 * edit posts.
 */

const DEFAULT_API_BASE = "https://api.mudbase.dev";
const DEFAULT_PROJECT_ID = "6a8b001ccd3ed654823a5732";
const DEFAULT_COLLECTION_ID = "6a8b005ccd3ed654823a5743";

export class AdminApiError extends Error {
  readonly status: number;
  /** Machine-readable detail from the API, e.g. the 409 duplicate_key payload. */
  readonly detail: Record<string, unknown>;
  constructor(message: string, status = 500, detail: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

function apiBase(env: BlogEnv): string {
  return env.MUDBASE_API_BASE ?? DEFAULT_API_BASE;
}

function apiKey(env: BlogEnv): string {
  const key = env.MUDBASE_API_KEY;
  if (!key) {
    throw new AdminApiError(
      "MUDBASE_API_KEY is not configured - the blog admin cannot write posts.",
      503,
    );
  }
  return key;
}

function dataUrl(env: BlogEnv, id?: string): string {
  const project = env.MUDBASE_PROJECT_ID ?? DEFAULT_PROJECT_ID;
  const collection = env.MUDBASE_COLLECTION_ID ?? DEFAULT_COLLECTION_ID;
  const base = `${apiBase(env)}/api/data/projects/${project}/collections/${collection}/data`;
  return id ? `${base}/${encodeURIComponent(id)}` : base;
}

function messageFrom(body: unknown, status: number): string {
  const b = body as { error?: unknown; message?: unknown; details?: unknown } | null;
  const candidate = b?.error ?? b?.message ?? b?.details;
  return typeof candidate === "string" && candidate.trim()
    ? candidate
    : `Request failed (${status})`;
}

async function call<T>(env: BlogEnv, url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey(env),
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  const text = await res.text();
  let body: unknown = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { error: text.slice(0, 300) };
  }

  if (!res.ok) {
    // Carry the API's own fields through (code, field, value) so callers can react to a
    // specific failure instead of only seeing a sentence.
    throw new AdminApiError(messageFrom(body, res.status), res.status, (body ?? {}) as Record<string, unknown>);
  }
  return body as T;
}

interface ListResponse {
  data?: Post[];
  items?: Post[];
  documents?: Post[];
}

/** Every post including drafts - the public reader only ever sees `status: "published"`. */
export async function listAllPosts(env: BlogEnv): Promise<Post[]> {
  const json = await call<ListResponse>(env, `${dataUrl(env)}?limit=200`, { method: "GET" });
  const posts = json.data ?? json.items ?? json.documents ?? [];
  // Newest first, by publish date where present so scheduled/backdated posts sort sensibly,
  // falling back to creation time for drafts that have never had a date set.
  return posts
    .slice()
    .sort((a, b) => (postSortKey(a) < postSortKey(b) ? 1 : -1));
}

function postSortKey(post: Post): string {
  return String(post.publishedAt || post.createdAt || "");
}

export async function getPostById(env: BlogEnv, id: string): Promise<Post | null> {
  const posts = await listAllPosts(env);
  return posts.find((p) => p._id === id) ?? null;
}

export interface PostInput {
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  coverImage: string;
  category: string;
  author: string;
  status: "draft" | "published";
  publishedAt: string;
}

export async function createPost(env: BlogEnv, input: PostInput): Promise<Post> {
  return call<Post>(env, dataUrl(env), { method: "POST", body: JSON.stringify(input) });
}

export async function updatePost(env: BlogEnv, id: string, input: Partial<PostInput>): Promise<Post> {
  return call<Post>(env, dataUrl(env, id), { method: "PATCH", body: JSON.stringify(input) });
}

export async function deletePost(env: BlogEnv, id: string): Promise<void> {
  await call<unknown>(env, dataUrl(env, id), { method: "DELETE" });
}

/* ------------------------------------------------------------------ */
/* Image upload                                                        */
/* ------------------------------------------------------------------ */

interface BucketSummary {
  id: string;
  name: string;
  isPublic: boolean;
}

/**
 * Resolved once per isolate. Bucket membership does not change between deploys, and re-listing
 * buckets on every image upload would add a round trip to each one.
 */
let cachedBucketId: string | null = null;

async function resolveBucketId(env: BlogEnv): Promise<string> {
  const configured = env.MUDBASE_BUCKET_ID;
  if (configured) return configured;
  if (cachedBucketId) return cachedBucketId;

  const project = env.MUDBASE_PROJECT_ID ?? DEFAULT_PROJECT_ID;
  const json = await call<{ buckets?: BucketSummary[] }>(
    env,
    `${apiBase(env)}/api/bucket/projects/${project}/buckets?limit=100`,
    { method: "GET" },
  );
  const buckets = json.buckets ?? [];
  // Cover images are served from /api/files/public/<id>, which only resolves for public
  // objects - uploading into a private bucket would produce a URL that 403s for readers.
  const target = buckets.find((b) => b.isPublic);
  if (!target) {
    throw new AdminApiError(
      "No public storage bucket found in this project. Create one, or set MUDBASE_BUCKET_ID.",
      503,
    );
  }
  cachedBucketId = target.id;
  return target.id;
}

/** Upload an image and return the public URL to insert into a post. */
export async function uploadImage(env: BlogEnv, file: File): Promise<string> {
  const bucketId = await resolveBucketId(env);
  const project = env.MUDBASE_PROJECT_ID ?? DEFAULT_PROJECT_ID;

  const form = new FormData();
  form.append("files", file); // the route reads req.files (multer .array), not a single field
  form.append("isPublic", "true");

  const res = await fetch(
    `${apiBase(env)}/api/bucket/projects/${project}/buckets/${bucketId}/files`,
    {
      method: "POST",
      headers: { "X-API-Key": apiKey(env) }, // no Content-Type: fetch must set the multipart boundary
      body: form,
      cache: "no-store",
    },
  );

  const text = await res.text();
  let body: { files?: { id?: string; url?: string }[] } = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    /* handled by the status check below */
  }
  if (!res.ok) throw new AdminApiError(messageFrom(body, res.status), res.status);

  const uploaded = body.files?.[0];
  if (uploaded?.url) return uploaded.url;
  if (uploaded?.id) return `${apiBase(env)}/api/files/public/${uploaded.id}`;
  throw new AdminApiError("Upload succeeded but returned no file reference", 502);
}
