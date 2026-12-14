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

  for (const [locale, file] of Object.entries(HOME_FILES)) {
    // oxlint-disable-next-line no-await-in-loop
    const html = await page("home", locale);
    const target = new URL(file, dist);
    // oxlint-disable-next-line no-await-in-loop
    await mkdir(new URL(".", target), { recursive: true });
    // oxlint-disable-next-line no-await-in-loop
    await writeFile(target, html);
  }

  await writeFile(new URL("404.html", dist), await page("not-found", "pt-BR"));
} finally {
  await vite.close();
}
