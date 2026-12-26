import { json } from "../../../lib/http";
import { requireAdmin } from "../../../lib/require-admin";
import { AdminApiError, createPost, listAllPosts, type PostInput } from "../../../lib/mudbase-admin";
import type { PagesContext } from "../../../lib/pages-env";

/*
 * Publishing no longer revalidates a cache. The blog is a static export, so a post written here
 * appears on the public site at the next build of the blog (see the Pages deploy notes in the PR).
 */

export async function onRequestGet({ request, env }: PagesContext): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  try {
    return json({ posts: await listAllPosts(env) });
  } catch (e) {
    const err = e as AdminApiError;
    return json({ ...(err.detail ?? {}), error: err.message }, { status: err.status ?? 500 });
  }
}

export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  try {
    const input = (await request.json()) as PostInput;
    if (!input?.title?.trim() || !input?.slug?.trim()) {
      return json({ error: "Title and slug are required" }, { status: 400 });
    }
    const post = await createPost(env, input);
    return json({ post }, { status: 201 });
  } catch (e) {
    const err = e as AdminApiError;
    return json({ ...(err.detail ?? {}), error: err.message }, { status: err.status ?? 500 });
  }
}
