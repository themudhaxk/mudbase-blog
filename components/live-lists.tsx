"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { PostCard } from "@/components/post-card";
import { PostSearch } from "@/components/post-search";
import { slugFromPathname } from "@/components/live-post";
import type { Post } from "@/lib/post-model";

/**
 * Reads the published list from /api/posts (optionally one category). Starts from the build's list
 * and replaces it with the live one. If the read fails, the list on screen stays.
 */
function useLivePosts(initial: Post[], category?: string): Post[] {
  const [posts, setPosts] = useState<Post[]>(initial);
  useEffect(() => {
    let current = true;
    const query = category ? `?category=${encodeURIComponent(category)}` : "";
    fetch(`/api/posts${query}`, { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ posts?: Post[] }>) : null))
      .then((body) => {
        if (current && body && Array.isArray(body.posts)) setPosts(body.posts);
      })
      .catch(() => {
        // Keep the list already on screen.
      });
    return () => {
      current = false;
    };
  }, [category]);
  return posts;
}

/** The home page list: search and the featured card, as before, from the live list. */
export function LiveHomeList({ initial }: { initial: Post[] }): React.JSX.Element {
  const posts = useLivePosts(initial);
  if (posts.length === 0) {
    return <p className="text-ink-500">No posts published yet - check back soon.</p>;
  }
  return <PostSearch posts={posts} />;
}

/**
 * A category page. The heading takes the category's own label from the live posts. The shell page
 * (a category the build never saw) starts with no posts and fills in from the live list.
 */
export function LiveCategory({
  category,
  label,
  initial,
}: {
  category: string;
  label: string;
  initial: Post[];
}): React.JSX.Element {
  // On the shell the route param is the shell's own slug, so the category comes from the URL.
  const fromUrl = slugFromPathname(usePathname());
  const posts = useLivePosts(initial, category === "placeholder" ? fromUrl : category);
  const heading = posts[0]?.category ?? label;
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-14">
      <p className="mb-3 font-mono text-xs uppercase tracking-widest text-mud-600 dark:text-mud-300">
        Category
      </p>
      <h1 className="mb-10 font-display text-3xl font-medium text-ink-950 dark:text-ink-50 md:text-4xl">
        {heading}
      </h1>
      <div className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2">
        {posts.map((post) => (
          <PostCard key={post._id} post={post} />
        ))}
      </div>
    </main>
  );
}
