// The public origin, used for the canonical URLs, the language alternates,
// Open Graph tags, robots.txt and the sitemap. A fork hosting its own copy
// sets SITE_URL at build time. Read by vite.config.ts and prerender.mjs.
export const SITE_URL = (
  process.env.SITE_URL ?? "https://calibrafacil.com"
).replace(/\/+$/, "");
