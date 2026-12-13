// Runs after `vite build`: renders each page to static HTML inside the built
// index.html, so the site reads without JavaScript and crawlers see the
// content. main.tsx then hydrates the same markup in the browser.
//
// The home page is published once per language: pt-BR at /index.html,
// English at /en/index.html, Canadian French at /fr/index.html and Spanish at
// /es/index.html. Each is rendered with its own catalog activated
// (production builds keep only message IDs, so pt-BR needs its catalog too)
// and carries its <html lang>, which is what the browser bundle reads to pick
// the same language. One 404.html serves every missing path (wrangler.jsonc);
// it is the pt-BR page with a line in English (src/components/landing/
// not-found.tsx).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { createServer } from "vite";

import { SITE_URL } from "./site-url.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = new URL("../dist/", import.meta.url);

const vite = await createServer({
  root,
  appType: "custom",
  logLevel: "error",
  server: { middlewareMode: true },
});

/** Where each language's home page is written, under dist/. */
const HOME_FILES = {
  "pt-BR": "index.html",
  en: "en/index.html",
  "fr-CA": "fr/index.html",
  es: "es/index.html",
};

try {
  const { render, renderHead } = await vite.ssrLoadModule(
    "/src/entry-server.tsx",
  );
  const template = await readFile(new URL("index.html", dist), "utf8");
  for (const marker of ["<!--app-html-->", "<!--app-head-->"]) {
    if (!template.includes(marker)) {
      throw new Error(`dist/index.html has no ${marker} placeholder`);
    }
  }
  if (!template.includes('<html lang="pt-BR">')) {
    throw new Error('dist/index.html has no <html lang="pt-BR">');
  }

  // Replacer functions, not strings: a string replacement would read "$&",
  // "$'" and the like in the rendered markup as patterns.
  async function page(id, locale) {
    const head = await renderHead(id, locale, SITE_URL);
    const body = await render(id, locale);
    let html = template
      .replace('<html lang="pt-BR">', () => `<html lang="${locale}">`)
      .replace("<!--app-head-->", () => head)
      .replace("<!--app-html-->", () => body);
    if (id === "not-found") {
      html = html.replace(
        '<div id="root">',
        '<div id="root" data-page="not-found">',
      );
    }
    return html;
  }

  // One page at a time: rendering activates its language globally.
  for (const [locale, file] of Object.entries(HOME_FILES)) {
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    const html = await page("home", locale);
    const target = new URL(file, dist);
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    await mkdir(new URL(".", target), { recursive: true });
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    await writeFile(target, html);
  }

  // Served by Cloudflare for any unknown path (wrangler.jsonc).
  await writeFile(new URL("404.html", dist), await page("not-found", "pt-BR"));
} finally {
  await vite.close();
}
