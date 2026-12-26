import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { LivePost } from "@/components/live-post";
import { getPostBySlug, getPublishedPosts } from "@/lib/mudbase";

/**
 * The shell page. Pages Functions serve it under the URL of a post that was published after the
 * last build; the browser then reads that post live (see components/live-post.tsx).
 */
const SHELL_SLUG = "placeholder";

interface PostPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  const posts = await getPublishedPosts();
  return [...posts.map((post) => ({ slug: post.slug })), { slug: SHELL_SLUG }];
}

export async function generateMetadata({ params }: PostPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (slug === SHELL_SLUG) return {};
  const post = await getPostBySlug(slug);
  if (!post) return { title: "Post not found" };

  return {
    title: post.title,
    description: post.excerpt,
    openGraph: {
      title: post.title,
      description: post.excerpt,
      images: [post.coverImage],
      type: "article",
      publishedTime: post.publishedAt,
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.excerpt,
      images: [post.coverImage],
    },
  };
}

export default async function PostPage({ params }: PostPageProps): Promise<React.JSX.Element> {
  const { slug } = await params;

  if (slug === SHELL_SLUG) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <LivePost built={null} />
        <SiteFooter />
      </div>
    );
  }

  const post = await getPostBySlug(slug);
  if (!post) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <LivePost built={post} />
      <SiteFooter />
    </div>
  );
}
