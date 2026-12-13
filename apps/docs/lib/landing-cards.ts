// The cards of the landing page's path chooser ("Escolha seu caminho" /
// "Choose your path"), read from content/docs/index.mdx (pt-BR) and
// index.en.mdx (English) so the search index lists each as a result of its
// own: the structured data of a page holds a card's text but not its title or
// its link, and the landing page is ranked low on purpose (it mentions
// everything), which hid the hosting section ("docker", "backup", "hospedar").

import type { Lang } from "./i18n.ts";

export type LandingCard = {
  title: string;
  href: string;
  text: string;
  /** The words a reader may search the card by that its text does not hold (`keywords="..."`). */
  keywords: string | null;
};

/** The section of each language's landing page whose cards are the ways in. */
export const LANDING_SECTION: Record<Lang, string> = {
  "pt-BR": "Escolha seu caminho",
  en: "Choose your path",
};

/** The landing page's file, under content/docs. */
export function landingFile(lang: Lang): string {
  return lang === "pt-BR" ? "index.mdx" : `index.${lang}.mdx`;
}

const CARD = /<Card\b([^>]*)>([\s\S]*?)<\/Card>/g;

function attribute(attributes: string, name: string): string | null {
  const match = new RegExp(`${name}="([^"]*)"`).exec(attributes);
  return match?.[1] ?? null;
}

/** The cards of the first grid under the language's `## Escolha seu caminho`. */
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

/** A card that leaves the docs (a link to the repository, say). */
export function isExternal(href: string): boolean {
  return /^https?:\/\//.test(href);
}
