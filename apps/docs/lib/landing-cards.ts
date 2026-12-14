import type { Lang } from "./i18n.ts";

export type LandingCard = {
  title: string;
  href: string;
  text: string;
  keywords: string | null;
};

export const LANDING_SECTION: Record<Lang, string> = {
  "pt-BR": "Escolha seu caminho",
  en: "Choose your path",
};

export function landingFile(lang: Lang): string {
  return lang === "pt-BR" ? "index.mdx" : `index.${lang}.mdx`;
}

const CARD = /<Card\b([^>]*)>([\s\S]*?)<\/Card>/g;

function attribute(attributes: string, name: string): string | null {
  const match = new RegExp(`${name}="([^"]*)"`).exec(attributes);
  return match?.[1] ?? null;
}

export function parseLandingCards(
  mdx: string,
  lang: Lang = "pt-BR",
): LandingCard[] {
  const heading = LANDING_SECTION[lang];
  const start = mdx.indexOf(`## ${heading}`);
  if (start === -1) return [];
  const rest = mdx.slice(start + heading.length + 3);
  const next = rest.search(/^## /m);
  const section = next === -1 ? rest : rest.slice(0, next);
  const cards: LandingCard[] = [];
  for (const match of section.matchAll(CARD)) {
    const title = attribute(match[1] ?? "", "title");
    const href = attribute(match[1] ?? "", "href");
    const text = (match[2] ?? "").replace(/\s+/g, " ").trim();
    const keywords = attribute(match[1] ?? "", "keywords");
    if (title && href && text) cards.push({ title, href, text, keywords });
  }
  return cards;
}

export function isExternal(href: string): boolean {
  return /^https?:\/\//.test(href);
}
