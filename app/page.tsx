import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { LiveHomeList } from "@/components/live-lists";
import { getPublishedPosts, toListPost } from "@/lib/mudbase";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
  // Re-declare siteName/type since a page-level openGraph replaces the layout's object;
  // url makes Next emit og:url for the home page.
  openGraph: {
    url: "/",
    siteName: "Mudbase Blog",
    type: "website",
  },
};

export default async function HomePage(): Promise<React.JSX.Element> {
  const posts = (await getPublishedPosts()).map(toListPost);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-14">
        <div className="mb-14">
          <p className="mb-3 font-mono text-xs uppercase tracking-widest text-mud-600 dark:text-mud-300">
            From the team
          </p>
          <h1 className="font-display text-4xl font-medium leading-tight text-ink-950 dark:text-ink-50 md:text-5xl">
            Notes on building without a second backend.
          </h1>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-ink-600 dark:text-ink-300">
            Migration guides, real showcase apps, and the engineering decisions behind
            Mudbase - written the way we&apos;d want to read them, bugs and all.
          </p>
        </div>

        {/* The build's list is rendered here; LiveHomeList then reads the live list, so a publish,
            edit or unpublish shows without a rebuild. Search runs on the list in the browser. */}
        <LiveHomeList initial={posts} />
      </main>
      <SiteFooter />
    </div>
  );
}
