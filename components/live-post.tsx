"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import ReactMarkdown from "react-markdown";
import { showcaseForSlug } from "@/lib/showcases";
import { ShowcaseLinksBar } from "@/components/showcase-links";
import { remarkPlugins, rehypePlugins } from "@/lib/markdown";
import { sharedMarkdownComponents } from "@/lib/markdown-components";
import { proxiedImageSrc } from "@/lib/image-proxy";
import type { Post } from "@/lib/post-model";

function stripTitleHeading(body: string, title: string): string {
  const firstHeadingPattern = new RegExp(`^#\\s+${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\n`);
  return body.replace(firstHeadingPattern, "");
}

function MarkdownImage({ src, alt }: { src?: string; alt?: string }): React.JSX.Element | null {
  if (!src) return null;
  // SVG files must not go through the Next.js image optimizer (/_next/image) because the
  // optimizer returns HTTP 400 for SVGs unless dangerouslyAllowSVG is set. Use the raw
  // path directly; local /images/*.svg static files serve fine without a proxy.
  // Non-SVG images still need the proxy to bypass api.mudbase.dev's CORP header.
  const resolvedSrc = src.toLowerCase().endsWith(".svg") ? src : proxiedImageSrc(src);
  // eslint-disable-next-line @next/next/no-img-element -- plain img avoids next/image's fill/dimension requirements inside free-flowing prose content
  return <img src={resolvedSrc} alt={alt ?? ""} loading="lazy" />;
}

/** The post slug from the browser location (the last path segment). */
export function slugFromPathname(pathname: string): string {
  return decodeURIComponent(pathname.split("/").filter(Boolean).pop() ?? "");
}

interface LivePostProps {
  /** The post as the build rendered it, or null on the shell page (a post the build never saw). */
  built: Post | null;
}

/**
 * The post body of /posts/<slug>. It starts from the build's copy (or the shell's loading state)
 * and then reads the live post, so an edit shows in the browser right away and an unpublished post
 * shows as gone. If the live read fails, the copy already on screen stays.
 */
export function LivePost({ built }: LivePostProps): React.JSX.Element {
  const slug = slugFromPathname(usePathname());
  const [view, setView] = useState<{ state: "loading" | "ready" | "gone"; post: Post | null }>(
    built ? { state: "ready", post: built } : { state: "loading", post: null },
  );

  useEffect(() => {
    let current = true;
    fetch(`/api/posts/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then(async (res) => {
        if (!current) return;
        if (res.status === 404) {
          setView({ state: "gone", post: null });
          return;
        }
        if (!res.ok) return;
        const body = (await res.json()) as { post: Post };
        setView({ state: "ready", post: body.post });
      })
      .catch(() => {
        // Keep what is already shown when the live read cannot be reached.
      });
    return () => {
      current = false;
    };
  }, [slug]);

  const post = view.post;
  useEffect(() => {
    if (post) document.title = `${post.title} - Mudbase Blog`;
  }, [post]);

  if (view.state === "loading" || !post) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-14">
        <p className="text-ink-500">{view.state === "loading" ? "Loading post…" : "This post is no longer published."}</p>
        <Link href="/" className="mt-6 inline-block font-mono text-xs uppercase tracking-wide text-ink-400 hover:text-mud-600">
          ← All posts
        </Link>
      </main>
    );
  }

  const content = stripTitleHeading(post.body, post.title);
  const showcase = showcaseForSlug(post.slug);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-14">
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wide text-ink-400 transition hover:text-mud-600 dark:hover:text-mud-300"
      >
        ← All posts
      </Link>

      <div className="mb-5 flex items-center gap-3 font-mono text-xs uppercase tracking-wide text-mud-600 dark:text-mud-300">
        <Link href={`/category/${post.category.toLowerCase()}`} className="hover:text-clay-500">
          {post.category}
        </Link>
        <span className="text-ink-300 dark:text-ink-600">·</span>
        <time dateTime={post.publishedAt}>{format(new Date(post.publishedAt), "MMMM d, yyyy")}</time>
        <span className="text-ink-300 dark:text-ink-600">·</span>
        <span>{post.author}</span>
      </div>

      <h1 className="font-display text-3xl font-medium leading-tight text-ink-950 dark:text-ink-50 md:text-4xl">
        {post.title}
      </h1>

      <div className="relative my-10 aspect-[16/9] overflow-hidden rounded-xl border border-ink-200 bg-ink-100 dark:border-ink-700 dark:bg-ink-900">
        <Image src={post.coverImage} alt="" fill sizes="768px" className="object-cover" priority />
      </div>

      {showcase && <ShowcaseLinksBar links={showcase} />}

      <div className="prose-mud">
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
          components={{ ...sharedMarkdownComponents, img: MarkdownImage }}
        >
          {content}
        </ReactMarkdown>
      </div>
    </main>
  );
}
