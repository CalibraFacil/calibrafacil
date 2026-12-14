import { defineI18n } from "fumadocs-core/i18n";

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

export function langPrefix(lang: Lang): string {
  return lang === defaultLanguage ? "" : `/${lang}`;
}

export function localizedPath(pathname: string, target: Lang): string {
  const segments = pathname.split("/").filter((segment) => segment.length > 0);
  const first = segments[0];
  if (first !== undefined && isLang(first)) segments.shift();
  if (target !== defaultLanguage) segments.unshift(target);
  return `/${segments.join("/")}`;
}
