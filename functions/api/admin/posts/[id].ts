import { json } from "../../../../lib/http";
import { requireAdmin } from "../../../../lib/require-admin";
import { AdminApiError, deletePost, updatePost, type PostInput } from "../../../../lib/mudbase-admin";
import type { PagesContext } from "../../../../lib/pages-env";

export async function onRequestPatch({ request, env, params }: PagesContext<{ id: string }>): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  try {
    const input = (await request.json()) as Partial<PostInput>;
    const post = await updatePost(env, params.id, input);
    return json({ post });
  } catch (e) {
    const err = e as AdminApiError;
    return json({ ...(err.detail ?? {}), error: err.message }, { status: err.status ?? 500 });
  }
}

export async function onRequestDelete({ request, env, params }: PagesContext<{ id: string }>): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  try {
    await deletePost(env, params.id);
    return json({ ok: true });
  } catch (e) {
    const err = e as AdminApiError;
    return json({ ...(err.detail ?? {}), error: err.message }, { status: err.status ?? 500 });
  }
}
