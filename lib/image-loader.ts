import type { ImageLoaderProps } from "next/image";

/**
 * Image loader for the static export (Cloudflare Pages has no image optimiser).
 *
 * Emits the same /_next/image URL the Vercel build produced, with the same query order and
 * the same default quality, so every image URL in the HTML is unchanged. The Pages Function at
 * functions/_next/image.ts answers it. It proxies the source file and does not resize it.
 */
export default function imageLoader({ src, width, quality }: ImageLoaderProps): string {
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${quality || 75}`;
}
