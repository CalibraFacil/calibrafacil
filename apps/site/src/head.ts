import { t } from "@lingui/core/macro";

import { LOCALES, type Locale } from "@calibra-facil/i18n/locales";

import { HOME_PATHS, HREFLANGS } from "@/i18n";
import { REPOSITORY_URL } from "@/lib/site";

const OG_LOCALES = {
  "pt-BR": "pt_BR",
  en: "en_US",
  "fr-CA": "fr_CA",
  es: "es_LA",
} as const satisfies Record<Locale, string>;

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (character) => ENTITIES[character] ?? "");
}

function meta(attribute: "name" | "property", key: string, content: string) {
  return `<meta ${attribute}="${key}" content="${escape(content)}" />`;
}

export type HeadPage = "home" | "not-found";

export function headTags(
  page: HeadPage,
  locale: Locale,
  siteUrl: string,
): string {
  const url = `${siteUrl}${HOME_PATHS[locale]}`;
  const title =
    page === "not-found"
      ? t`Página não encontrada · CalibraFácil`
      : t`CalibraFácil · software de código aberto para laboratórios de calibração`;
  const description = t`Software de código aberto (licença MIT) para laboratórios de calibração sob a ISO/IEC 17025: incerteza conforme o GUM, certificados com verificação pública, portal do cliente e aplicativo desktop que funciona offline, em português, inglês, francês e espanhol.`;
  const ogTitle = t`CalibraFácil · software de código aberto para laboratórios de calibração`;
  const ogDescription = t`Fluxo de calibração, incerteza conforme o GUM, certificados com verificação pública e portal do cliente, em quatro idiomas. Licença MIT.`;
  const ogImageAlt = t`A tela inicial do sistema do laboratório de calibração CalibraFácil, com as calibrações que aguardam revisão, em dados fictícios.`;
  const schemaDescription = t`Software de código aberto para laboratórios de calibração: cálculo de incerteza conforme o GUM, certificados com revisão, aprovação e verificação pública, assinatura ICP-Brasil no Brasil e portal do cliente, em português, inglês, francês e espanhol.`;

  const tags = [`<title>${escape(title)}</title>`];
  tags.push(meta("name", "description", description));
  if (page === "not-found") {
    tags.push(meta("name", "robots", "noindex"));
  } else {
    tags.push(`<link rel="canonical" href="${url}" />`);
    for (const alternate of LOCALES) {
      tags.push(
        `<link rel="alternate" hreflang="${HREFLANGS[alternate]}" href="${siteUrl}${HOME_PATHS[alternate]}" />`,
      );
    }
    tags.push(
      `<link rel="alternate" hreflang="x-default" href="${siteUrl}${HOME_PATHS["pt-BR"]}" />`,
    );
    tags.push(meta("property", "og:url", url));
  }
  tags.push(meta("property", "og:locale", OG_LOCALES[locale]));
  for (const alternate of LOCALES) {
    if (alternate !== locale) {
      tags.push(meta("property", "og:locale:alternate", OG_LOCALES[alternate]));
    }
  }
  tags.push(meta("property", "og:title", ogTitle));
  tags.push(meta("property", "og:description", ogDescription));
  tags.push(meta("property", "og:image:alt", ogImageAlt));
  if (page === "home") {
    const schema = JSON.stringify(
      {
        "@context": "https://schema.org",
        "@type": "SoftwareSourceCode",
        name: "CalibraFácil",
        url,
        inLanguage: locale,
        codeRepository: REPOSITORY_URL,
        license: `${REPOSITORY_URL}/blob/main/LICENSE`,
        programmingLanguage: "TypeScript",
        description: schemaDescription,
      },
      null,
      2,
    ).replace(/</g, "\\u003c");
    tags.push(`<script type="application/ld+json">\n${schema}\n</script>`);
  }
  return tags.join("\n    ");
}
