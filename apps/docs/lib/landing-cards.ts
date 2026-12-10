// The cards of the landing page's path chooser ("Escolha seu caminho"), read
// from content/docs/index.mdx so the search index lists each as a result of
// its own: the structured data of a page holds a card's text but not its title
// or its link, and the landing page is ranked low on purpose (it mentions
// everything), which hid the hosting guide ("docker", "backup", "hospedar").

export type LandingCard = {
  title: string;
  href: string;
  text: string;
  /** The words a reader may search the card by that its text does not hold (`keywords="..."`). */
  keywords: string | null;
};

/** The section of the landing page whose cards are the ways in. */
export const LANDING_SECTION = "Escolha seu caminho";

const CARD = /<Card\b([^>]*)>([\s\S]*?)<\/Card>/g;

function attribute(attributes: string, name: string): string | null {
  const match = new RegExp(`${name}="([^"]*)"`).exec(attributes);
  return match?.[1] ?? null;
}

/** The cards of the first grid under `## Escolha seu caminho`. */
export function parseLandingCards(mdx: string): LandingCard[] {
  const start = mdx.indexOf(`## ${LANDING_SECTION}`);
  if (start === -1) return [];
  const rest = mdx.slice(start + LANDING_SECTION.length + 3);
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

/** A card that leaves the docs (the hosting guide and the architecture notes live in the repository). */
export function isExternal(href: string): boolean {
  return /^https?:\/\//.test(href);
}

/**
 * Where a card that leaves the docs says it goes, in the place of the docs'
 * name in the trail of a search result: the reader sees the result is not a
 * page of the docs before choosing it.
 */
export const EXTERNAL_TRAIL = "Repositório (GitHub)";
