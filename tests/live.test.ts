/**
 * Request-time freshness: the live read, the sitemap, and the decisions the Pages Functions make
 * from them. Run with `npm test`. No network: fetch is replaced in each test.
 */
import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  fetchLivePublishedPosts,
  findLivePost,
  isPublished,
  LIVE_CACHE_CONTROL,
  postsInCategory,
} from "../lib/live-posts";
import { buildSitemapXml, SITE_BASE } from "../lib/sitemap-xml";
import type { Post } from "../lib/post-model";
import { onRequestGet as postPage } from "../functions/posts/[slug]";
import { onRequestGet as categoryPage } from "../functions/category/[category]";
import { onRequestGet as sitemapFn } from "../functions/sitemap.xml";
import { onRequestGet as postApi } from "../functions/api/posts/[slug]";
import { onRequest as middleware } from "../functions/_middleware";
import type { BlogEnv, PagesContext } from "../lib/pages-env";

function post(overrides: Partial<Post> & { slug: string }): Post {
  return {
    _id: "0123456789abcdef01234567",
    title: `Title ${overrides.slug}`,
    excerpt: "",
    body: "one two three",
    coverImage: "",
    category: "Guide",
    author: "Mudbase Team",
    status: "published",
    publishedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubCms(payload: unknown, status = 200): { urls: string[] } {
  const seen = { urls: [] as string[] };
  globalThis.fetch = (async (input: string | URL | Request) => {
    seen.urls.push(String(input));
    return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return seen;
}

/** A Pages context whose static layer answers `staticStatus` for the page, and records what was asked. */
function context(
  url: string,
  opts: { params?: Record<string, string>; staticStatus?: number; env?: BlogEnv } = {},
): { ctx: PagesContext<Record<string, string>>; asked: string[] } {
  const asked: string[] = [];
  const ctx: PagesContext<Record<string, string>> = {
    request: new Request(url),
    env: opts.env ?? {},
    params: opts.params ?? {},
    next: async (input?: Request | string) => {
      const target = typeof input === "string" ? input : input ? input.url : url;
      const path = new URL(target).pathname;
      asked.push(path);
      // The shell pages exist in the build; only the requested path can be missing from it.
      const status = path.endsWith("/placeholder") ? 200 : (opts.staticStatus ?? 200);
      return new Response(status === 404 ? "static 404" : "<html>built</html>", {
        status,
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
      });
    },
  };
  return { ctx, asked };
}

describe("live read", () => {
  it("keeps published posts only, newest first", async () => {
    const payload = {
      data: [
        post({ slug: "old", publishedAt: "2026-01-01T00:00:00.000Z" }),
        post({ slug: "draft", status: "draft", publishedAt: "2026-12-30T00:00:00.000Z" }),
        post({ slug: "new", publishedAt: "2026-12-20T00:00:00.000Z" }),
      ],
    };
    stubCms(payload);
    const posts = await fetchLivePublishedPosts({});
    assert.deepEqual(posts?.map((p) => p.slug), ["new", "old"]);
  });

  it("asks for published posts only, anonymously, at the configured base", async () => {
    const seen = stubCms({ data: [] });
    await fetchLivePublishedPosts({ MUDBASE_API_BASE: "https://cms.example.test", MUDBASE_COLLECTION_ID: "c1", MUDBASE_PROJECT_ID: "p1" });
    const url = new URL(seen.urls[0]);
    assert.equal(url.origin, "https://cms.example.test");
    assert.match(url.pathname, /\/projects\/p1\/collections\/c1\/data$/);
    assert.equal(url.searchParams.get("filter"), JSON.stringify({ status: "published" }));
  });

  it("returns null when the CMS is down, so the build is served instead", async () => {
    stubCms({ error: "down" }, 503);
    assert.equal(await fetchLivePublishedPosts({}), null);
    globalThis.fetch = (async () => {
      throw new TypeError("network");
    }) as typeof fetch;
    assert.equal(await fetchLivePublishedPosts({}), null);
  });

  it("treats an empty list as a real answer, not a failure", async () => {
    stubCms({ data: [] });
    assert.deepEqual(await fetchLivePublishedPosts({}), []);
  });

  it("drops any document whose status is not published even if the CMS returned it", async () => {
    stubCms({ data: [post({ slug: "leaked", status: "draft" })] });
    assert.deepEqual(await fetchLivePublishedPosts({}), []);
    assert.equal(isPublished({ status: "published" }), true);
    assert.equal(isPublished({ status: "draft" }), false);
  });

  it("finds a post by slug and a category case-insensitively", () => {
    const posts = [post({ slug: "a", category: "Migration" }), post({ slug: "b", category: "Guide" })];
    assert.equal(findLivePost(posts, "a")?.slug, "a");
    assert.equal(findLivePost(posts, "missing"), undefined);
    assert.deepEqual(postsInCategory(posts, "migration").map((p) => p.slug), ["a"]);
  });

  it("uses a 60 second edge window with a short stale window", () => {
    assert.equal(LIVE_CACHE_CONTROL, "public, s-maxage=60, stale-while-revalidate=30");
  });
});

describe("sitemap", () => {
  it("lists home, published posts and categories in the build's order and shape", () => {
    const xml = buildSitemapXml([
      post({ slug: "one", category: "Guide", updatedAt: "2026-12-02T10:00:00Z" }),
      post({ slug: "two", category: "Migration" }),
    ]);
    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
    const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    assert.deepEqual(locs, [
      SITE_BASE,
      `${SITE_BASE}/posts/one`,
      `${SITE_BASE}/posts/two`,
      `${SITE_BASE}/category/guide`,
      `${SITE_BASE}/category/migration`,
    ]);
    assert.match(xml, /<lastmod>2026-12-02T10:00:00.000Z<\/lastmod>/);
  });

  it("escapes markup in values", () => {
    const xml = buildSitemapXml([post({ slug: "a&b", category: "x<y" })]);
    assert.ok(xml.includes("/posts/a&amp;b"));
    assert.ok(xml.includes("/category/x&lt;y"));
  });
});

describe("post page function", () => {
  beforeEach(() => {
    globalThis.fetch = realFetch;
  });

  it("serves the built page for a published post the build saw", async () => {
    stubCms({ data: [post({ slug: "p1" })] });
    const { ctx, asked } = context("https://blog.test/posts/p1", { params: { slug: "p1" } });
    const res = await postPage(ctx as PagesContext<{ slug: string }>);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Cache-Control"), LIVE_CACHE_CONTROL);
    assert.equal(res.headers.get("Content-Type"), "text/html; charset=utf-8");
    assert.deepEqual(asked, ["/posts/p1"]);
  });

  it("serves the shell for a published post the build never saw", async () => {
    stubCms({ data: [post({ slug: "fresh" })] });
    const { ctx, asked } = context("https://blog.test/posts/fresh", { params: { slug: "fresh" }, staticStatus: 404 });
    const res = await postPage(ctx as PagesContext<{ slug: string }>);
    assert.equal(res.status, 200);
    assert.deepEqual(asked, ["/posts/fresh", "/posts/placeholder"]);
  });

  it("answers 404 for a draft or unknown slug, using the site 404 page", async () => {
    stubCms({ data: [post({ slug: "p1" })] });
    const { ctx, asked } = context("https://blog.test/posts/draft-one", { params: { slug: "draft-one" }, staticStatus: 404 });
    const res = await postPage(ctx as PagesContext<{ slug: string }>);
    assert.equal(res.status, 404);
    assert.deepEqual(asked, ["/404.html"]);
  });

  it("falls back to the build's own response when the CMS cannot be read", async () => {
    stubCms({}, 500);
    const { ctx, asked } = context("https://blog.test/posts/p1", { params: { slug: "p1" } });
    const res = await postPage(ctx as PagesContext<{ slug: string }>);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("Cache-Control"), "public, max-age=0, must-revalidate");
    assert.deepEqual(asked, ["/posts/p1"]);
  });
});

describe("category and sitemap functions", () => {
  it("answers 404 for a category with no published post", async () => {
    stubCms({ data: [post({ slug: "p1", category: "Guide" })] });
    const { ctx } = context("https://blog.test/category/nothing", { params: { category: "nothing" }, staticStatus: 404 });
    assert.equal((await categoryPage(ctx as PagesContext<{ category: string }>)).status, 404);
  });

  it("serves the shell for a category that gained its first post after the build", async () => {
    stubCms({ data: [post({ slug: "p1", category: "Launch" })] });
    const { ctx, asked } = context("https://blog.test/category/launch", { params: { category: "launch" }, staticStatus: 404 });
    assert.equal((await categoryPage(ctx as PagesContext<{ category: string }>)).status, 200);
    assert.deepEqual(asked, ["/category/launch", "/category/placeholder"]);
  });

  it("builds the sitemap from the live list and sets the XML headers", async () => {
    stubCms({ data: [post({ slug: "live-one" })] });
    const { ctx } = context("https://blog.test/sitemap.xml");
    const res = await sitemapFn(ctx);
    assert.equal(res.headers.get("Content-Type"), "application/xml");
    assert.equal(res.headers.get("Cache-Control"), LIVE_CACHE_CONTROL);
    assert.match(await res.text(), /\/posts\/live-one/);
  });

  it("the post API never returns a draft", async () => {
    stubCms({ data: [post({ slug: "p1" })] });
    const { ctx } = context("https://blog.test/api/posts/draft", { params: { slug: "draft" } });
    const res = await postApi({ ...ctx, params: { slug: "draft" } } as PagesContext<{ slug: string }>);
    assert.equal(res.status, 404);
  });
});

describe("gate for deploy configuration files", () => {
  it("never answers /_headers or /_redirects, and does not reach the static layer", async () => {
    for (const path of ["/_headers", "/_redirects"]) {
      const { ctx, asked } = context(`https://blog.test${path}`);
      const res = await middleware(ctx);
      assert.equal(res.status, 404, path);
      assert.deepEqual(asked, []);
    }
  });

  it("still sends admin pages without a session to login", async () => {
    const { ctx } = context("https://blog.test/admin", { env: { BLOG_ADMIN_SECRET: "0123456789abcdef" } });
    const res = await middleware(ctx);
    assert.equal(res.status, 307);
    assert.match(res.headers.get("Location") ?? "", /\/admin\/login\?next=%2Fadmin$/);
  });
});
