import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { BUDGET_POINT } from "./components/landing/calibration-example";
import { render, renderHead } from "./entry-server";
import { LICENSE_URL } from "./lib/site";

/*
 * The English page, /en/, as scripts/prerender.mjs renders it. Its own file:
 * rendering activates the page's language for the whole module (Lingui and
 * the shared number formatters), and app.test.tsx asserts pt-BR.
 */

const SITE = "https://calibrafacil.com";
const PT_HOME = await render("home", "pt-BR");
const PT_HEAD = await renderHead("home", "pt-BR", SITE);
const NOT_FOUND = await render("not-found", "pt-BR");
const NOT_FOUND_HEAD = await renderHead("not-found", "pt-BR", SITE);
const HOME = await render("home", "en");
const HEAD = await renderHead("home", "en", SITE);

/** Visible text: every "<…>" skipped by a character scan, as app.test.tsx does. */
function text(markup: string): string {
  let visible = "";
  let insideTag = false;
  for (const character of markup) {
    if (character === "<") insideTag = true;
    else if (character === ">") insideTag = false;
    else if (!insideTag) visible += character;
  }
  // One pass, so a decoded "&" never starts another entity ("&amp;quot;").
  return visible
    .replace(/&(amp|#x27|quot);/g, (_, entity: string) =>
      entity === "amp" ? "&" : entity === "quot" ? '"' : "'",
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** Every opening <a> tag, whole. */
function anchorTags(html: string): string[] {
  return [...html.matchAll(/<a\s[^>]*>/g)].map((match) => match[0]);
}

function attribute(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

/** The links to the other language's page (language-link.tsx). */
function languageLinks(html: string): string[] {
  return anchorTags(html).filter(
    (tag) => attribute(tag, "hrefLang") && attribute(tag, "lang"),
  );
}

/** The alt text of every <img>, in order. */
function alts(markup: string): string[] {
  return [...markup.matchAll(/<img\s[^>]*>/g)].map(
    (match) => attribute(match[0], "alt") ?? "",
  );
}

/** Every file the page's <picture>s point at. */
function imageFiles(markup: string): string[] {
  const files = new Set<string>();
  for (const match of markup.matchAll(/\s(?:src|srcSet|srcset)="([^"]*)"/g)) {
    for (const entry of (match[1] ?? "").split(",")) {
      const path = entry.trim().split(/\s+/)[0];
      if (path?.startsWith("/shots/")) files.add(path);
    }
  }
  return [...files];
}

function section(html: string, id: string): string {
  const start = html.indexOf(`<section id="${id}"`);
  if (start < 0) throw new Error(`no section "${id}"`);
  return html.slice(start, html.indexOf("</section>", start));
}

describe("English home page", () => {
  it("speaks English: the headline, the sections and the footer", () => {
    const visible = text(HOME);
    expect(visible).toContain("From request to verifiable certificate");
    expect(visible).toContain("The uncertainty calculation is done for you");
    expect(visible).toContain("Customers verify the certificate themselves");
    expect(visible).toContain("Your lab, on your own server");
    expect(visible).toContain("Open source under the MIT license.");
    // No pt-BR copy left in the page's own words.
    for (const phrase of [
      "Do pedido ao",
      "O cálculo de incerteza",
      "Seu laboratório",
      "Código aberto sob",
      "Ver como funciona",
      "licença MIT",
    ]) {
      expect(visible, phrase).not.toContain(phrase);
    }
  });

  it("writes numbers the English way: 0.22 mg, 95.45%", () => {
    const budget = text(section(HOME, "incerteza"));
    expect(budget).toContain("±0.22 mg");
    expect(budget).toContain("0.109 mg");
    expect(budget).toContain("p ≈ 95.45%");
    expect(budget).toContain("67.2%");
    expect(budget).not.toMatch(/\d,\d/);
    expect(BUDGET_POINT.nominal).toBe(10);
  });

  it("shows the app's English screenshots and the shared pt-BR certificate", () => {
    const files = imageFiles(HOME);
    const app = files.filter((path) => !path.startsWith("/shots/cert-"));
    const certificate = files.filter((path) => path.startsWith("/shots/cert-"));
    expect(app.length).toBeGreaterThan(0);
    expect(app.filter((path) => !path.startsWith("/shots/en/"))).toEqual([]);
    expect(certificate.length).toBeGreaterThan(0);
    for (const file of files) {
      const path = fileURLToPath(new URL(`../public${file}`, import.meta.url));
      expect(() => readFileSync(path), file).not.toThrow();
    }
    // The certificate is issued in Portuguese, and the page says so.
    expect(text(section(HOME, "certificado"))).toContain(
      "Certificates are issued in Portuguese.",
    );
  });

  it("describes the pictures in English", () => {
    const record = alts(section(HOME, "produto"))[0] ?? "";
    expect(record).toContain("The record of calibration CAL-2026-0093");
    expect(record).toContain("10 g: error 0.00000 g, U 0.00022 g, k 2.02");
    expect(record).toContain("50 g: error +0.00009 g, U 0.00090 g, k 2.00");
    const verification = alts(section(HOME, "certificado")).find((alt) =>
      alt.startsWith("The public verification page"),
    );
    expect(verification).toContain("calibration of 12/03/2026");
  });

  it("links to the other languages' pages, each named in itself", () => {
    const links = languageLinks(HOME);
    expect(links.length).toBeGreaterThanOrEqual(6);
    expect(
      [...new Set(links.map((link) => attribute(link, "href")))].sort(),
    ).toEqual(["/", "/es/", "/fr/"]);
    for (const link of links) {
      const href = attribute(link, "href");
      const expected = { "/": "pt-BR", "/fr/": "fr", "/es/": "es" }[href ?? ""];
      expect(attribute(link, "hrefLang")).toBe(expected);
    }
    expect(text(HOME)).toContain("Português");
    expect(text(HOME)).toContain("Français");
    expect(text(HOME)).toContain("Español");
  });

  it("keeps its in-page links on the English page", () => {
    const anchors = anchorTags(HOME)
      .map((tag) => attribute(tag, "href") ?? "")
      .filter((href) => href.includes("#"));
    expect(anchors.length).toBeGreaterThan(0);
    expect(
      anchors.filter(
        (href) => !href.startsWith("/en/#") && !href.startsWith("#"),
      ),
    ).toEqual([]);
  });

  it("links to the English user documentation", () => {
    const hrefs = anchorTags(HOME).map((tag) => attribute(tag, "href"));
    expect(hrefs).toContain("/docs/en/");
    expect(hrefs).not.toContain("/docs/");
  });

  it("names the license and no copyright holder", () => {
    const footer = HOME.slice(HOME.indexOf("<footer"));
    expect(footer).toContain(`href="${LICENSE_URL}"`);
    expect(text(footer)).toContain("MIT license");
    expect(text(HOME)).not.toMatch(/copyright|©/i);
  });
});

describe("the pages' heads", () => {
  it("gives the English page its language, canonical URL and alternates", () => {
    expect(HEAD).toContain(
      "<title>CalibraFácil · open-source software for calibration laboratories</title>",
    );
    expect(HEAD).toContain(`<link rel="canonical" href="${SITE}/en/" />`);
    expect(HEAD).toContain(
      `<link rel="alternate" hreflang="pt-BR" href="${SITE}/" />`,
    );
    expect(HEAD).toContain(
      `<link rel="alternate" hreflang="en" href="${SITE}/en/" />`,
    );
    expect(HEAD).toContain(
      `<link rel="alternate" hreflang="x-default" href="${SITE}/" />`,
    );
    expect(HEAD).toContain('<meta property="og:locale" content="en_US" />');
    expect(HEAD).toContain(
      '<meta property="og:locale:alternate" content="pt_BR" />',
    );
    expect(HEAD).toContain(`<meta property="og:url" content="${SITE}/en/" />`);
    expect(HEAD).toMatch(/<meta name="description" content="Open-source/);
    expect(HEAD).toContain('"inLanguage": "en"');
  });

  it("gives the pt-BR page the same alternates and its own canonical URL", () => {
    expect(PT_HEAD).toContain(`<link rel="canonical" href="${SITE}/" />`);
    expect(PT_HEAD).toContain(
      `<link rel="alternate" hreflang="en" href="${SITE}/en/" />`,
    );
    expect(PT_HEAD).toContain('<meta property="og:locale" content="pt_BR" />');
    expect(PT_HEAD).toContain(
      '<meta property="og:locale:alternate" content="en_US" />',
    );
    expect(PT_HEAD).toContain(
      "<title>CalibraFácil · software de código aberto para laboratórios de calibração</title>",
    );
  });

  it("keeps the 404 page out of the index, with no canonical URL", () => {
    expect(NOT_FOUND_HEAD).toContain(
      '<meta name="robots" content="noindex" />',
    );
    expect(NOT_FOUND_HEAD).not.toContain("canonical");
    expect(NOT_FOUND_HEAD).not.toContain("hreflang");
  });
});

describe("pt-BR pages", () => {
  it("link to the English, French and Spanish pages, each named in itself", () => {
    const links = languageLinks(PT_HOME);
    expect(links.length).toBeGreaterThanOrEqual(6);
    const english = links.filter((link) => attribute(link, "href") === "/en/");
    expect(english.length).toBeGreaterThanOrEqual(2);
    for (const link of english) {
      expect(attribute(link, "hrefLang")).toBe("en");
      expect(attribute(link, "lang")).toBe("en");
    }
    expect(
      [...new Set(links.map((link) => attribute(link, "href")))].sort(),
    ).toEqual(["/en/", "/es/", "/fr/"]);
  });

  it("keep the 404 page in pt-BR with a way to the English page", () => {
    expect(text(NOT_FOUND)).toContain("Página não encontrada");
    expect(text(NOT_FOUND)).toContain("Go to the English page");
    expect(NOT_FOUND).toMatch(/<div lang="en"/);
  });
});
