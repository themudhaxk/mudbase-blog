import type { Post } from "./mudbase";

/**
 * Browser-side loader for the admin pages. The pages are static now, so they fetch their data
 * from the /api/admin functions (same origin, session cookie attached by the browser).
 */
export async function fetchAdminPosts(): Promise<{ posts: Post[]; error: string | null }> {
  try {
    const res = await fetch("/api/admin/posts", { cache: "no-store" });
    const body = (await res.json().catch(() => ({}))) as { posts?: Post[]; error?: string };
    if (!res.ok) return { posts: [], error: body.error ?? "Could not load posts." };
    return { posts: body.posts ?? [], error: null };
  } catch {
    return { posts: [], error: "Could not load posts." };
  }
}
