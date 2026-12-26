import { json } from "../../../lib/http";
import { requireAdmin } from "../../../lib/require-admin";
import { AdminApiError, uploadImage } from "../../../lib/mudbase-admin";
import type { PagesContext } from "../../../lib/pages-env";

/** Largest image accepted. Bounded here so a huge upload is refused before it reaches storage. */
const MAX_BYTES = 10 * 1024 * 1024;

export async function onRequestPost({ request, env }: PagesContext): Promise<Response> {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return json({ error: "Image exceeds the 10MB limit" }, { status: 413 });
    }
    if (!file.type.startsWith("image/")) {
      return json({ error: "Only image files are supported" }, { status: 400 });
    }
    return json({ url: await uploadImage(env, file) });
  } catch (e) {
    const err = e as AdminApiError;
    return json({ error: err.message }, { status: err.status ?? 500 });
  }
}
