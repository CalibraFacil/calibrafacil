import { LanguagesIcon } from "lucide-react";

import type { Locale } from "@calibra-facil/i18n/locales";
import { cn } from "@calibra-facil/ui/utils";

import { HOME_PATHS, pageLocale } from "@/i18n";

/*
 * The way to the page in the other language. Each language is named in
 * itself, as a reader of it looks for it, and the link says which language
 * the page it opens is in (hreflang) and which its own name is in (lang).
 * The URL is the only switch: nothing is stored and nothing redirects.
 */

// Language names in their own language: never translated.
const NAMES = {
  // oxlint-disable-next-line calibra/no-unlocalized-strings -- a language named in itself
  "pt-BR": "Português",
  en: "English",
} as const satisfies Record<Locale, string>;

/** The other language's page: its locale, its address and its own name. */
export function otherLanguage(): {
  locale: Locale;
  href: string;
  name: string;
} {
  const locale: Locale = pageLocale() === "en" ? "pt-BR" : "en";
  return { locale, href: HOME_PATHS[locale], name: NAMES[locale] };
}

export function LanguageLink({
  className,
  onClick,
}: {
  className?: string;
  onClick?: () => void;
}) {
  const other = otherLanguage();
  return (
    <a
      href={other.href}
      hrefLang={other.locale}
      lang={other.locale}
      onClick={onClick}
      className={cn("inline-flex items-center gap-2", className)}
    >
      <LanguagesIcon aria-hidden className="size-4 shrink-0" />
      {other.name}
    </a>
  );
}
