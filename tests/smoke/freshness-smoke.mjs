#!/usr/bin/env node
/**
 * End-to-end freshness check against `wrangler pages dev out` with MUDBASE_API_BASE pointed at the
 * mock CMS started here. Nothing touches the production posts collection.
 *
 * Environment (names only; the password is read from the environment, never printed):
 *   SMOKE_BASE       blog dev server, for example http://127.0.0.1:8790
 *   SMOKE_PASSWORD   the admin password the dev server was started with
 *   SMOKE_MOCK_PORT  port for the mock CMS, which the dev server must use as MUDBASE_API_BASE
 *   CHROME_BIN       optional headless Chromium binary
 *   PLAYWRIGHT_MODULE optional path to the playwright module
 *
 * Exit 0 when every check passes, 1 otherwise.
 */
import http from "node:http";

const BASE = process.env.SMOKE_BASE ?? "http://127.0.0.1:8790";
const PASSWORD = process.env.SMOKE_PASSWORD ?? "";
const MOCK_PORT = Number(process.env.SMOKE_MOCK_PORT ?? 8799);
const PLAYWRIGHT = process.env.PLAYWRIGHT_MODULE ?? "/home/mudhaxk/node_modules/playwright/index.mjs";
const PAGEVIEWS = "smokecollection";

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  " + detail : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- mock CMS
const docs = new Map();
function seed(slug, fields) {
  const id = (slug.replace(/[^a-f0-9]/g, "") + "000000000000000000000000").slice(0, 24);
  docs.set(id, {
    _id: id, slug, title: fields.title, excerpt: "seed", body: fields.body ?? "Seed body.",
    coverImage: "", category: fields.category ?? "Guide", author: "Mudbase Team",
    status: fields.status ?? "published", publishedAt: fields.publishedAt ?? "2026-12-01T00:00:00.000Z",
    createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  });
  return id;
}
seed("from-an-instagram-shop-to-a-website", { title: "Seed title before edit", body: "Seed body before edit." });
seed("how-to-describe-your-business-to-a-site-builder", { title: "Seed second post", body: "Second seed." });

let nextId = 1;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${MOCK_PORT}`);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString("utf8");
  const json = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const m = /^\/api\/data\/projects\/[^/]+\/collections\/([^/]+)\/data(?:\/([^/?]+))?$/.exec(url.pathname);
  if (!m) return json(404, { error: "mock: no route" });
  const [, collection, id] = m;
  if (collection === PAGEVIEWS) {
    if (req.method === "GET") return json(200, { data: [] });
    return json(201, {});
  }
  const hasKey = Boolean(req.headers["x-api-key"]);
  if (req.method === "GET" && !id) {
    const all = [...docs.values()];
    const visible = hasKey ? all : all.filter((d) => d.status === "published");
    return json(200, { data: visible });
  }
  if (req.method === "POST" && !id) {
    if (!hasKey) return json(401, { error: "key required" });
    const doc = { ...JSON.parse(raw || "{}"), _id: String(nextId++).padStart(24, "0") };
    doc.updatedAt = doc.createdAt = new Date().toISOString();
    docs.set(doc._id, doc);
    return json(201, doc);
  }
  if (!id || !docs.has(id)) return json(404, { error: "mock: not found" });
  if (req.method === "PATCH") {
    if (!hasKey) return json(401, { error: "key required" });
    const next = { ...docs.get(id), ...JSON.parse(raw || "{}"), updatedAt: new Date().toISOString() };
    docs.set(id, next);
    return json(200, next);
  }
  if (req.method === "DELETE") {
    if (!hasKey) return json(401, { error: "key required" });
    docs.delete(id);
    return json(200, { ok: true });
  }
  return json(405, { error: "mock: method" });
});
await new Promise((r) => server.listen(MOCK_PORT, "127.0.0.1", r));

// ---------------------------------------------------------------- helpers
let cookie = "";
async function admin(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, data, text };
}
async function status(path) {
  const res = await fetch(BASE + path, { redirect: "manual" });
  await res.arrayBuffer();
  return res.status;
}
async function waitFor(label, fn, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await fn()) return { ok: true, secs: (Date.now() - started) / 1000 };
    await sleep(500);
  }
  return { ok: false, secs: (Date.now() - started) / 1000, label };
}

// ---------------------------------------------------------------- browser
const { chromium } = await import(PLAYWRIGHT);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || undefined,
  args: ["--disable-dev-shm-usage", "--disable-gpu"],
});
const page = await (await browser.newContext()).newPage();
async function visibleText(path, expectText, timeoutMs = 15000) {
  await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
  const r = await waitFor(expectText, async () => (await page.innerText("body")).includes(expectText), timeoutMs);
  return r;
}
async function absentText(path, text) {
  await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
  await sleep(4000);
  return !(await page.innerText("body")).includes(text);
}

// ---------------------------------------------------------------- run
const ts = Date.now().toString(36);
const slug = `fresh-${ts}`;
const title = `Fresh ${ts}`;
const bodyText = `Freshly drafted body ${ts}`;
let postId = "";

try {
  const login = await fetch(BASE + "/api/admin/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: PASSWORD }),
  });
  cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  check("admin login", login.status === 200 && cookie.startsWith("mb-blog-admin="));

  // 1. a draft is invisible everywhere
  const created = await admin("POST", "/api/admin/posts", {
    title, slug, excerpt: "smoke", body: `## ${title}\n\n${bodyText}.`, coverImage: "",
    category: "Launch", author: "Mudbase Team", status: "draft", publishedAt: new Date().toISOString(),
  });
  postId = created.data?.post?._id ?? "";
  check("draft created through the admin", created.status === 201 && postId !== "");
  check("draft: /posts/<slug> is 404", (await status(`/posts/${slug}`)) === 404);
  check("draft: not in /api/posts", !(await (await fetch(BASE + "/api/posts")).text()).includes(slug));
  check("draft: not in sitemap", !(await (await fetch(BASE + "/sitemap.xml")).text()).includes(slug));

  // 2. publish: visible in the API, sitemap, category and the browser, without a rebuild
  const publishedAt = Date.now();
  const pub = await admin("PATCH", `/api/admin/posts/${postId}`, { status: "published" });
  check("publish through the admin", pub.status === 200);
  const apiUp = await waitFor("api", async () => (await status(`/api/posts/${slug}`)) === 200);
  check("published: /api/posts/<slug> is 200", apiUp.ok, `after ${((Date.now() - publishedAt) / 1000).toFixed(1)}s`);
  check("published: /posts/<slug> is 200 (shell, no build)", (await status(`/posts/${slug}`)) === 200);
  check("published: in sitemap.xml", (await (await fetch(BASE + "/sitemap.xml")).text()).includes(`/posts/${slug}`));
  for (const path of ["/sitemap.xml", `/posts/${slug}`, `/api/posts/${slug}`, "/api/posts"]) {
    const cc = (await fetch(BASE + path)).headers.get("cache-control") ?? "";
    check(`live response carries the 60 s edge rule: ${path}`, cc.includes("s-maxage=60"), cc);
  }
  check("published: new category page is 200", (await status("/category/launch")) === 200);
  const home = await visibleText("/", title);
  check("browser home lists the new post with no rebuild", home.ok, `after ${home.secs.toFixed(1)}s`);
  const article = await visibleText(`/posts/${slug}`, bodyText);
  check("browser post page renders the body from the live read", article.ok, `after ${article.secs.toFixed(1)}s`);
  const cat = await visibleText("/category/launch", title);
  check("browser category page lists the post", cat.ok, `after ${cat.secs.toFixed(1)}s`);

  // 3. edit an existing (build-time) post: the browser shows the edited title
  const seedId = [...docs.values()].find((d) => d.slug === "from-an-instagram-shop-to-a-website")._id;
  const edit = await admin("PATCH", `/api/admin/posts/${seedId}`, { title: "Edited live title" });
  check("edit through the admin", edit.status === 200);
  const editedView = await visibleText("/posts/from-an-instagram-shop-to-a-website", "Edited live title");
  check("edited existing post shows the new title in the browser", editedView.ok, `after ${editedView.secs.toFixed(1)}s`);

  // 4. unpublish: gone from the API, sitemap, home and the post URL
  const unpublishedAt = Date.now();
  await admin("PATCH", `/api/admin/posts/${postId}`, { status: "draft" });
  const gone = await waitFor("gone", async () => (await status(`/api/posts/${slug}`)) === 404);
  check("unpublished: /api/posts/<slug> is 404", gone.ok, `after ${((Date.now() - unpublishedAt) / 1000).toFixed(1)}s`);
  check("unpublished: /posts/<slug> is 404", (await status(`/posts/${slug}`)) === 404);
  check("unpublished: gone from sitemap.xml", !(await (await fetch(BASE + "/sitemap.xml")).text()).includes(slug));
  check("unpublished: gone from the browser home", await absentText("/", title));
  check("unpublished: category page no longer lists it", await absentText("/category/launch", title));

  // 4b. a post the build DID write (a static page exists): unpublishing it must still 404 the page
  const seedDoc = [...docs.values()].find((d) => d.slug === "from-an-instagram-shop-to-a-website");
  await admin("PATCH", `/api/admin/posts/${seedDoc._id}`, { status: "draft" });
  const staticGone = await waitFor("static gone", async () => (await status("/posts/from-an-instagram-shop-to-a-website")) === 404);
  check("unpublished build-time post: /posts/<slug> is 404", staticGone.ok, `status ${await status("/posts/from-an-instagram-shop-to-a-website")}`);
  check("unpublished build-time post: gone from the API", (await status("/api/posts/from-an-instagram-shop-to-a-website")) === 404);
  await admin("PATCH", `/api/admin/posts/${seedDoc._id}`, { status: "published" });
  check("republished build-time post: /posts/<slug> is 200 again", (await waitFor("back", async () => (await status("/posts/from-an-instagram-shop-to-a-website")) === 200)).ok);

  // 5. CMS unreadable: the build is served unchanged
  await new Promise((r) => server.close(r));
  const fallbackStatus = await status("/posts/from-an-instagram-shop-to-a-website");
  check("CMS down: built post still served (static fallback)", fallbackStatus === 200, `status ${fallbackStatus}`);
} catch (err) {
  check("smoke completed without exception", false, String(err).slice(0, 200));
} finally {
  await browser.close();
  if (server.listening) await new Promise((r) => server.close(r));
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} of ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
