import type { Post } from "./post-model";

/** Same origin and entry order as the build-time sitemap in app/sitemap.ts. */
export const SITE_BASE = "https://blog.mudbase.dev";

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** ISO timestamp as Next writes it (`toISOString`), or the raw value when it does not parse. */
function isoOrRaw(value: string): string {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? value : new Date(time).toISOString();
}

/**
 * The sitemap for the live published posts. Same entries and layout as the build-time sitemap:
 * home, one entry per post, then one per category. Only published posts are passed in.
 */
export function buildSitemapXml(posts: Post[]): string {
  const entries: string[] = [];
  entries.push(
    `<url>\n<loc>${xmlEscape(SITE_BASE)}</loc>\n<changefreq>daily</changefreq>\n<priority>1</priority>\n</url>`,
  );
  for (const post of posts) {
    const lastmod = post.updatedAt ?? post.publishedAt;
    entries.push(
      `<url>\n<loc>${xmlEscape(`${SITE_BASE}/posts/${post.slug}`)}</loc>\n` +
        (lastmod ? `<lastmod>${xmlEscape(isoOrRaw(lastmod))}</lastmod>\n` : "") +
        `<changefreq>monthly</changefreq>\n</url>`,
    );
  }
  const categories = Array.from(new Set(posts.map((post) => post.category.toLowerCase())));
  for (const category of categories) {
    entries.push(
      `<url>\n<loc>${xmlEscape(`${SITE_BASE}/category/${category}`)}</loc>\n` +
        `<changefreq>weekly</changefreq>\n<priority>0.6</priority>\n</url>`,
    );
  }
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    entries.join("\n") +
    `\n</urlset>\n`
  );
}
