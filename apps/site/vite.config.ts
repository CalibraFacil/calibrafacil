import { fileURLToPath } from "node:url";

import { lingui } from "@lingui/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import { SITE_URL } from "./scripts/site-url.mjs";

// The home page in each language, and the language each one is offered to
// (src/i18n.ts, HREFLANGS). The sitemap lists every one, each with its
// alternates (hreflang), as Google reads them from a sitemap.
const PAGES = [
  { path: "/", hreflang: "pt-BR", locale: "pt-BR" },
  { path: "/en/", hreflang: "en", locale: "en" },
  { path: "/fr/", hreflang: "fr", locale: "fr-CA" },
  { path: "/es/", hreflang: "es", locale: "es" },
];

function sitemap(): string {
  const alternates = [
    ...PAGES.map(
      (page) =>
        `    <xhtml:link rel="alternate" hreflang="${page.hreflang}" href="${SITE_URL}${page.path}" />`,
    ),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}/" />`,
  ].join("\n");
  const urls = PAGES.map(
    (page) =>
      `  <url>\n    <loc>${SITE_URL}${page.path}</loc>\n${alternates}\n  </url>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

// Absolute URLs only exist at build time, so they are written into
// index.html and into the two crawler files here instead of in the app.
function siteUrl(): Plugin {
  return {
    name: "calibra-site-url",
    transformIndexHtml(html) {
      return html.replaceAll("%SITE_URL%", SITE_URL);
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\nSitemap: ${SITE_URL}/docs/sitemap.xml\n`,
      });
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: sitemap(),
      });
    },
  };
}

/**
 * The dev server's stand-in for scripts/prerender.mjs: writes the localized
 * <head> tags (src/head.ts) and the page's language into index.html (English
 * under /en/, French under /fr/, Spanish under /es/), so the dev page reads as
 * the built one. The body still renders in the browser.
 */
function devHead(): Plugin {
  return {
    name: "calibra-site-dev-head",
    apply: "serve",
    async transformIndexHtml(html, context) {
      const server = context.server;
      if (!server) return html;
      const url = context.originalUrl ?? "/";
      const locale =
        PAGES.find((page) => page.path !== "/" && url.startsWith(page.path))
          ?.locale ?? "pt-BR";
      const entry = await server.ssrLoadModule("/src/entry-server.tsx");
      const head: unknown = await entry.renderHead?.("home", locale, SITE_URL);
      return html
        .replace('<html lang="pt-BR">', `<html lang="${locale}">`)
        .replace("<!--app-head-->", () =>
          typeof head === "string" ? head : "",
        );
    },
  };
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    // @calibra-facil/ui components use Lingui macros (see src/i18n.ts).
    lingui({
      macroTransform: true,
      configPath: fileURLToPath(
        new URL("../../lingui.config.ts", import.meta.url),
      ),
    }),
    siteUrl(),
    devHead(),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    // Extra hostnames the dev server answers to (tunnels, LAN devices),
    // comma-separated. Localhost always works.
    allowedHosts: (process.env.VITE_DEV_ALLOWED_HOSTS ?? "")
      .split(",")
      .map((host) => host.trim())
      .filter(Boolean),
  },
});
