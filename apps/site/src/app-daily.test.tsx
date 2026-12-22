import { describe, expect, it } from "vitest";

import { SITE_LOCALES, type SiteLocale } from "./i18n";

import { render } from "./entry-server";

const PAGES: Record<SiteLocale, string> = {
  "pt-BR": await render("home", "pt-BR"),
  en: await render("home", "en"),
  "fr-CA": await render("home", "fr-CA"),
  es: await render("home", "es"),
};

function page(locale: SiteLocale): string {
  return PAGES[locale];
}

function section(html: string, id: string): string {
  const start = html.indexOf(`<section id="${id}"`);
  if (start < 0) throw new Error(`no section "${id}"`);
  return html.slice(start, html.indexOf("</section>", start));
}

function headings(html: string): string[] {
  return [...html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)].map(
    (match) => match[1] ?? "",
  );
}

describe("the section on everyday work", () => {
  it("sits between the certificate and the portal, in every language", () => {
    for (const locale of SITE_LOCALES) {
      const html = page(locale);
      const certificate = html.indexOf('<section id="certificado"');
      const daily = html.indexOf('<section id="dia-a-dia"');
      const portal = html.indexOf('<section id="portal"');
      expect(certificate).toBeGreaterThan(0);
      expect(daily).toBeGreaterThan(certificate);
      expect(portal).toBeGreaterThan(daily);
    }
  });

  it("is translated: no item reads as the pt-BR one", () => {
    const source = headings(section(page("pt-BR"), "dia-a-dia"));
    expect(source.length).toBeGreaterThan(0);
    for (const locale of SITE_LOCALES.filter((other) => other !== "pt-BR")) {
      const translated = headings(section(page(locale), "dia-a-dia"));
      expect(translated).toHaveLength(source.length);
      translated.forEach((heading, index) => {
        expect(heading).not.toBe(source[index]);
      });
    }
  });
});
