import { defineI18n } from "fumadocs-core/i18n";

// The languages of the documentation. pt-BR is the default and has no prefix
// (/docs/...), so every link written before the English pages existed keeps
// working; English lives under /docs/en/....
//
// Files follow fumadocs' "dot" convention: `page.mdx` is pt-BR, `page.en.mdx`
// is its English version, `meta.json` / `meta.en.json` the same for a folder.
// A page with no English file shows its pt-BR text in the English tree
// (fumadocs falls back to the default language).
//
// The site is a static export: there is no middleware to rewrite `/x` to
// `/pt-BR/x`. Each language is a route tree of its own instead
// (app/(pt-BR)/[[...slug]] and app/(en)/en/[[...slug]]), so the exported
// files sit at the paths the loader's URLs name.
export const languages = ["pt-BR", "en"] as const;

export type Lang = (typeof languages)[number];

export const defaultLanguage: Lang = "pt-BR";

export const i18n = defineI18n<Lang>({
  languages: [...languages],
  defaultLanguage,
  hideLocale: "default-locale",
  parser: "dot",
});

export function isLang(value: string): value is Lang {
  return languages.some((lang) => lang === value);
}

/** The prefix of a language's URLs: none for the default one. */
export function langPrefix(lang: Lang): string {
  return lang === defaultLanguage ? "" : `/${lang}`;
}

/**
 * The same page in another language: `/metodos/formulas` ↔
 * `/en/metodos/formulas`. Every page has the same slug in both languages
 * (only the file name carries the language), so the switch only moves the
 * prefix. The pathname is the router's, without the /docs base path.
 */
export function localizedPath(pathname: string, target: Lang): string {
  const segments = pathname.split("/").filter((segment) => segment.length > 0);
  const first = segments[0];
  if (first !== undefined && isLang(first)) segments.shift();
  if (target !== defaultLanguage) segments.unshift(target);
  return `/${segments.join("/")}`;
}
