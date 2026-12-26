"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { PostEditor } from "@/components/admin/post-editor";
import { fetchAdminPosts } from "@/lib/admin-client";
import type { Post } from "@/lib/mudbase";

/**
 * Loads one post for /admin/edit/<id>. The id comes from the browser location, not the route
 * params, because the static export only contains the placeholder page.
 */
export function EditPostView(): React.JSX.Element {
  const pathname = usePathname();
  const id = decodeURIComponent(pathname.split("/").filter(Boolean).pop() ?? "");
  const [state, setState] = useState<{ post: Post | null; categories: string[]; error: string | null } | null>(null);

  useEffect(() => {
    let live = true;
    void fetchAdminPosts().then(({ posts, error }) => {
      if (!live) return;
      const post = posts.find((p) => p._id === id) ?? null;
      const categories = [...new Set(posts.map((p) => p.category).filter(Boolean))].sort();
      setState({ post, categories, error: error && !post ? error : null });
    });
    return () => {
      live = false;
    };
  }, [id]);

  if (!state) {
    return (
      <AdminShell>
        <p className="text-sm text-ink-500 dark:text-ink-400">Loading post…</p>
      </AdminShell>
    );
  }

  if (state.error) {
    return (
      <AdminShell>
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {state.error}
        </p>
      </AdminShell>
    );
  }

  if (!state.post) {
    return (
      <AdminShell>
        <p className="text-sm text-ink-500 dark:text-ink-400">Post not found.</p>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <PostEditor post={state.post} categories={state.categories} />
    </AdminShell>
  );
}
