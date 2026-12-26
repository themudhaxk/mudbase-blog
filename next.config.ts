import type { NextConfig } from "next";

// Static export for Cloudflare Pages. Response headers and the one permanent redirect live in
// public/_headers and public/_redirects, because Pages applies those files and Next ignores
// headers() and redirects() under output: "export".
const nextConfig: NextConfig = {
  output: "export",
  // F-07 (pentest 2026-10-18, LOW): Next.js adds "x-powered-by: Next.js" to every
  // response by default. This header fingerprints the framework; disable it.
  poweredByHeader: false,
  turbopack: {
    root: __dirname,
  },
  images: {
    // Pages has no image optimiser. The loader keeps the same /_next/image URL shape the Vercel
    // build produced; functions/_next/image.ts answers it (proxy only, no resize).
    loader: "custom",
    loaderFile: "./lib/image-loader.ts",
    // Covers are uploaded once under a new file id, so a long optimizer TTL is safe and keeps
    // visitors from paying for a cold resize after every deploy.
    minimumCacheTTL: 60 * 60 * 24 * 30,
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [360, 720],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "api.mudbase.dev",
        pathname: "/api/files/**",
      },
      {
        protocol: "https",
        hostname: "**.r2.dev",
      },
      {
        protocol: "https",
        hostname: "**.cloudflarestorage.com",
      },
    ],
  },
};

export default nextConfig;
