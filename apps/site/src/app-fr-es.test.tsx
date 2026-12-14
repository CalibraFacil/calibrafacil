import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { render, renderHead } from "./entry-server";

const SITE = "https://calibrafacil.com";
const FR = await render("home", "fr-CA");
const FR_HEAD = await renderHead("home", "fr-CA", SITE);
const ES = await render("home", "es");
const ES_HEAD = await renderHead("home", "es", SITE);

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

function hrefs(html: string): string[] {
  return [...html.matchAll(/<a\s[^>]*href="([^"]*)"/g)].map(
    (match) => match[1] ?? "",
  );
}

function section(html: string, id: string): string {
  const start = html.indexOf(`<section id="${id}"`);
  if (start < 0) throw new Error(`no section "${id}"`);
  return html.slice(start, html.indexOf("</section>", start));
}

describe("French home page", () => {
  it("speaks Canadian French", () => {
    const visible = text(FR);
    expect(visible).toContain("De la demande au certificat vérifiable");
    expect(visible).toContain("Votre laboratoire, sur votre serveur");
    expect(visible).not.toContain("Do pedido ao");
    expect(visible).not.toContain("Seu laboratório");
  });

  it("writes numbers the French way: a decimal comma", () => {
    expect(text(section(FR, "incerteza"))).toMatch(/±0,22\s?mg/);
  });

  it("keeps its links on /fr/ and sends to the English docs", () => {
    const anchors = hrefs(FR).filter((href) => href.includes("#"));
    expect(anchors.length).toBeGreaterThan(0);
    expect(
      anchors.filter(
        (href) => !href.startsWith("/fr/#") && !href.startsWith("#"),
      ),
    ).toEqual([]);
    expect(hrefs(FR)).toContain("/docs/en/");
  });

  it("has its own head: lang, canonical URL and every alternate", () => {
    expect(FR_HEAD).toContain(`<link rel="canonical" href="${SITE}/fr/" />`);
    for (const [hreflang, path] of [
      ["pt-BR", "/"],
      ["en", "/en/"],
      ["fr", "/fr/"],
      ["es", "/es/"],
      ["x-default", "/"],
    ]) {
      expect(FR_HEAD).toContain(
        `<link rel="alternate" hreflang="${hreflang}" href="${SITE}${path}" />`,
      );
    }
    expect(FR_HEAD).toContain('<meta property="og:locale" content="fr_CA" />');
    expect(FR_HEAD).toContain('"inLanguage": "fr-CA"');
  });
});

describe("Spanish home page", () => {
  it("speaks Spanish", () => {
    const visible = text(ES);
    expect(visible).toContain("De la solicitud al certificado verificable");
    expect(visible).toContain("Su laboratorio, en su servidor");
    expect(visible).not.toContain("Do pedido ao");
  });

  it("writes numbers the Latin American way (es-419): a decimal point", () => {
    const budget = text(section(ES, "incerteza"));
    expect(budget).toContain("0.22");
    expect(budget).not.toMatch(/0,22/);
  });

  it("keeps its links on /es/ and sends to the English docs", () => {
    const anchors = hrefs(ES).filter((href) => href.includes("#"));
    expect(
      anchors.filter(
        (href) => !href.startsWith("/es/#") && !href.startsWith("#"),
      ),
    ).toEqual([]);
    expect(hrefs(ES)).toContain("/docs/en/");
  });

  it("has its own head", () => {
    expect(ES_HEAD).toContain(`<link rel="canonical" href="${SITE}/es/" />`);
    expect(ES_HEAD).toContain('<meta property="og:locale" content="es_LA" />');
    expect(ES_HEAD).toContain(
      '<meta property="og:locale:alternate" content="fr_CA" />',
    );
    expect(ES_HEAD).toContain('"inLanguage": "es"');
  });
});

function attribute(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

function publicFile(path: string): Buffer {
  return readFileSync(
    fileURLToPath(new URL(`../public${path}`, import.meta.url)),
  );
}

function webpSize(file: Buffer): { width: number; height: number } | null {
  if (file.toString("ascii", 12, 16) !== "VP8L") return null;
  const bits = file.readUInt32LE(21);
  return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
}

function pictures(markup: string) {
  return [...markup.matchAll(/<(?:img|source)\s[^>]*>/g)].flatMap((match) => {
    const tag = match[0];
    const srcSet = attribute(tag, "srcSet") ?? attribute(tag, "srcset");
    if (!srcSet?.includes("/shots/")) return [];
    const larger = srcSet.split(",").at(-1)?.trim().split(/\s+/)[0] ?? "";
    return [
      {
        larger,
        width: Number(attribute(tag, "width")),
        height: Number(attribute(tag, "height")),
      },
    ];
  });
}

describe.each([
  ["French", FR, "/shots/fr/"],
  ["Spanish", ES, "/shots/es/"],
])("the %s page's screenshots", (_, markup, folder) => {
  const shots = pictures(markup);

  it("show the app and the certificate in the page's language", () => {
    const certificate = shots.filter(({ larger }) =>
      larger.startsWith(`${folder}cert-`),
    );
    expect(shots.length).toBeGreaterThan(0);
    expect(shots.filter(({ larger }) => !larger.startsWith(folder))).toEqual(
      [],
    );
    expect(certificate.length).toBeGreaterThan(0);
  });

  it("point at files that exist, at the size the page declares", () => {
    for (const shot of shots) {
      const file = publicFile(shot.larger);
      const size = webpSize(file);
      if (size)
        expect(size, shot.larger).toEqual({
          width: shot.width,
          height: shot.height,
        });
    }
    for (const match of markup.matchAll(/\s(?:src|srcSet)="([^"]*)"/g)) {
      for (const entry of (match[1] ?? "").split(",")) {
        const path = entry.trim().split(/\s+/)[0] ?? "";
        if (path.startsWith("/shots/")) {
          expect(() => publicFile(path), path).not.toThrow();
        }
      }
    }
  });
});

describe("the verification page's description", () => {
  it("names the certificate language the page shows", () => {
    expect(section(FR, "certificado")).toContain(
      "la langue du certificat, le français canadien",
    );
    expect(section(ES, "certificado")).toContain(
      "el idioma del certificado, español de México",
    );
  });
});

describe("the certificate's caption", () => {
  it("names the page's language and the other three", () => {
    expect(text(section(FR, "certificado"))).toContain(
      "Le certificat CAL-2026-0093 en français canadien,",
    );
    expect(text(section(FR, "certificado"))).toContain(
      "en portugais, en anglais et en espagnol",
    );
    expect(text(section(ES, "certificado"))).toContain(
      "El certificado CAL-2026-0093 en español de México,",
    );
    expect(text(section(ES, "certificado"))).toContain(
      "en portugués, inglés y francés",
    );
  });
});
