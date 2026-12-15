import { describe, expect, it } from "vitest";

import {
  ACCREDITATION_BODIES,
  ACCREDITATION_BODY_CODES,
} from "@calibra-facil/shared/accreditation";
import { SITE_LOCALES, type SiteLocale } from "./i18n";

import { NAMED_BODIES } from "./components/landing/lab-section";
import { render } from "./entry-server";

const BRAZIL: Record<SiteLocale, string> = {
  "pt-BR": "No Brasil",
  en: "In Brazil",
  "fr-CA": "Au Brésil",
  es: "En Brasil",
};

const PAGES: Record<SiteLocale, string> = {
  "pt-BR": await render("home", "pt-BR"),
  en: await render("home", "en"),
  "fr-CA": await render("home", "fr-CA"),
  es: await render("home", "es"),
};

function page(locale: SiteLocale): string {
  return PAGES[locale];
}

function text(markup: string): string {
  let visible = "";
  let insideTag = false;
  for (const character of markup) {
    if (character === "<") insideTag = true;
    else if (character === ">") insideTag = false;
    else if (!insideTag) visible += character;
  }
  return visible
    .replace(/&(amp|#x27|quot);/g, (_, entity: string) =>
      entity === "amp" ? "&" : entity === "quot" ? '"' : "'",
    )
    .replace(/\s+/g, " ")
    .trim();
}

function section(html: string, id: string): string {
  const start = html.indexOf(`<section id="${id}"`);
  if (start < 0) throw new Error(`no section "${id}"`);
  return html.slice(start, html.indexOf("</section>", start));
}

function item(html: string, key: string): string {
  const start = html.indexOf(`data-item="${key}"`);
  if (start < 0) throw new Error(`no item "${key}"`);
  return html.slice(start, html.indexOf("</li>", start));
}

function headings(html: string): string[] {
  return [...html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)].map((match) =>
    text(match[1] ?? ""),
  );
}

describe("the section for labs in Brazil and abroad", () => {
  it("sits between the portal and the install close in every language", () => {
    for (const locale of SITE_LOCALES) {
      const html = page(locale);
      const portal = html.indexOf('<section id="portal"');
      const lab = html.indexOf('<section id="laboratorio"');
      const run = html.indexOf('<section id="rodar"');
      expect(portal).toBeGreaterThan(0);
      expect(lab).toBeGreaterThan(portal);
      expect(run).toBeGreaterThan(lab);
    }
  });

  it("is translated: no item reads as the pt-BR one", () => {
    const source = headings(section(page("pt-BR"), "laboratorio"));
    expect(source.length).toBeGreaterThan(0);
    for (const locale of SITE_LOCALES.filter((other) => other !== "pt-BR")) {
      const translated = headings(section(page(locale), "laboratorio"));
      expect(translated).toHaveLength(source.length);
      translated.forEach((heading, index) => {
        expect(heading).not.toBe(source[index]);
      });
    }
  });

  it("names only accrediting bodies the product lets a lab choose", () => {
    for (const code of NAMED_BODIES) {
      expect(ACCREDITATION_BODY_CODES).toContain(code);
    }
    for (const locale of SITE_LOCALES) {
      const visible = text(item(page(locale), "accreditation"));
      for (const code of NAMED_BODIES) {
        const body = ACCREDITATION_BODIES.find((entry) => entry.code === code);
        expect(visible).toContain(body?.name);
      }
    }
  });

  it("says Brazil wherever a feature is Brazil's alone", () => {
    for (const locale of SITE_LOCALES) {
      const html = page(locale);
      expect(text(item(html, "erp"))).toContain(BRAZIL[locale]);
      expect(text(item(html, "nfse"))).toContain(BRAZIL[locale]);
      expect(text(section(html, "certificado"))).toContain(
        `${BRAZIL[locale]},`,
      );
    }
  });

  it("says the scheduled e-mails go out at the lab's local hour", () => {
    const localHour: Record<SiteLocale, string> = {
      "pt-BR": "os e-mails agendados saem na hora local do laboratório",
      en: "scheduled e-mails go out at the lab's local hour",
      "fr-CA":
        "les courriels programmés partent à l’heure locale du laboratoire",
      es: "los correos electrónicos programados salen a la hora local del laboratorio",
    };
    for (const locale of SITE_LOCALES) {
      expect(text(item(page(locale), "currency"))).toContain(localHour[locale]);
    }
  });

  it("disclaims any tie to an accrediting body, now that it names them", () => {
    const disclaimers: Record<SiteLocale, string> = {
      "pt-BR": "qualquer organismo de acreditação",
      en: "any accreditation body",
      "fr-CA": "aucun organisme d’accréditation",
      es: "ningún organismo de acreditación",
    };
    for (const locale of SITE_LOCALES) {
      expect(text(page(locale))).toContain(disclaimers[locale]);
    }
  });
});
