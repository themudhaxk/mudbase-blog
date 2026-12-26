"use client";

import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { PostEditor } from "@/components/admin/post-editor";
import { fetchAdminPosts } from "@/lib/admin-client";

export default function NewPostPage(): React.JSX.Element {
  const [categories, setCategories] = useState<string[] | null>(null);

  useEffect(() => {
    let live = true;
    // Suggests categories already in use so the blog doesn't accumulate near-duplicate labels.
    // A category list is a convenience; failing to load it must not block writing a post.
    void fetchAdminPosts().then(({ posts }) => {
      if (live) setCategories([...new Set(posts.map((p) => p.category).filter(Boolean))].sort());
    });
    return () => {
      live = false;
    };
  }, []);

  return <AdminShell>{categories && <PostEditor categories={categories} />}</AdminShell>;
}
