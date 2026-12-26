import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { LiveCategory } from "@/components/live-lists";
import { getPublishedPosts, toListPost } from "@/lib/mudbase";

/**
 * The shell page. Pages Functions serve it under the URL of a category that gained its first
 * published post after the last build; the browser then reads that category live.
 */
const SHELL_SLUG = "placeholder";

interface CategoryPageProps {
  params: Promise<{ category: string }>;
}

export async function generateStaticParams(): Promise<Array<{ category: string }>> {
  const posts = await getPublishedPosts();
  const categories = Array.from(new Set(posts.map((post) => post.category)));
  return [
    ...categories.map((category) => ({ category: category.toLowerCase() })),
    { category: SHELL_SLUG },
  ];
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { category } = await params;
  if (category === SHELL_SLUG) return {};
  const label = capitalize(category);
  const key = category.toLowerCase();

  return {
    title: `${label} posts`,
    description:
      key === "migration"
        ? "Migration guides and platform-move write-ups from the Mudbase blog."
        : key === "showcase"
          ? "Real showcase apps built on Mudbase, torn down and explained."
          : `All ${label} posts from the Mudbase blog.`,
    alternates: {
      canonical: `/category/${category}`,
    },
    openGraph: {
      title: `${label} posts - Mudbase Blog`,
      url: `/category/${category}`,
      siteName: "Mudbase Blog",
      type: "website",
    },
  };
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default async function CategoryPage({ params }: CategoryPageProps): Promise<React.JSX.Element> {
  const { category } = await params;

  if (category === SHELL_SLUG) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <LiveCategory category={SHELL_SLUG} label="" initial={[]} />
        <SiteFooter />
      </div>
    );
  }

  const allPosts = await getPublishedPosts();
  const matchedCategory = allPosts.find(
    (post) => post.category.toLowerCase() === category.toLowerCase()
  )?.category;

  if (!matchedCategory) notFound();

  const posts = allPosts
    .filter((post) => post.category === matchedCategory)
    .map(toListPost);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <LiveCategory category={category} label={matchedCategory} initial={posts} />
      <SiteFooter />
    </div>
  );
}
