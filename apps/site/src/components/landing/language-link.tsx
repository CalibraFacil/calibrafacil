import { t } from "@lingui/core/macro";
import { ChevronDownIcon, LanguagesIcon } from "lucide-react";

import { LOCALES, type Locale } from "@calibra-facil/i18n/locales";
import { cn } from "@calibra-facil/ui/utils";

import { HOME_PATHS, HREFLANGS, pageLocale } from "@/i18n";

/*
 * The ways to the page in the other languages. Each language is named in
 * itself, as a reader of it looks for it, and each link says which language
 * the page it opens is in (hreflang) and which its own name is in (lang).
 * The URL is the only switch: nothing is stored and nothing redirects.
 */

// Language names in their own language: never translated.
const NAMES = {
  // oxlint-disable-next-line calibra/no-unlocalized-strings -- a language named in itself
  "pt-BR": "Português",
  en: "English",
  // oxlint-disable-next-line calibra/no-unlocalized-strings -- a language named in itself
  "fr-CA": "Français",
  // oxlint-disable-next-line calibra/no-unlocalized-strings -- a language named in itself
  es: "Español",
} as const satisfies Record<Locale, string>;

type Language = { locale: Locale; href: string; name: string };

/** Every other language's page: its locale, its address and its own name. */
function otherLanguages(): Language[] {
  const current = pageLocale();
  return LOCALES.filter((locale) => locale !== current).map((locale) => ({
    locale,
    href: HOME_PATHS[locale],
    name: NAMES[locale],
  }));
}

function LanguageAnchor({
  language,
  className,
  onClick,
}: {
  language: Language;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <a
      href={language.href}
      hrefLang={HREFLANGS[language.locale]}
      lang={language.locale}
      onClick={onClick}
      className={className}
    >
      {language.name}
    </a>
  );
}

/** One link per other language, in a row (the footer). */
export function LanguageLinks({ className }: { className?: string }) {
  return (
    <ul
      aria-label={t`Outros idiomas`}
      className="flex flex-wrap items-center gap-x-4 gap-y-1"
    >
      <li aria-hidden className="flex items-center">
        <LanguagesIcon className="size-4 shrink-0 text-tx-2" />
      </li>
      {otherLanguages().map((language) => (
        <li key={language.locale}>
          <LanguageAnchor
            language={language}
            className={cn("inline-flex items-center", className)}
          />
        </li>
      ))}
    </ul>
  );
}

/** The other languages as items of a list (the phone menu). */
export function LanguageListItems({
  className,
  onClick,
}: {
  className?: string;
  onClick?: () => void;
}) {
  return otherLanguages().map((language) => (
    <li key={language.locale}>
      <LanguageAnchor
        language={language}
        onClick={onClick}
        className={cn("flex items-center gap-2", className)}
      />
    </li>
  ));
}

/**
 * The bar's language switch: the page's own language, opening the others. A
 * native disclosure, so it works before the page hydrates.
 */
export function LanguageMenu({ className }: { className?: string }) {
  const current = pageLocale();
  const name = NAMES[current];
  return (
    <details className="group relative">
      <summary
        aria-label={t`Idioma: ${name}`}
        className={cn(
          "inline-flex cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden",
          className,
        )}
      >
        <LanguagesIcon aria-hidden className="size-4 shrink-0" />
        <span lang={current}>{name}</span>
        <ChevronDownIcon
          aria-hidden
          className="size-3.5 shrink-0 transition-transform duration-150 group-open:rotate-180"
        />
      </summary>
      <ul className="absolute right-0 z-50 mt-1 min-w-40 rounded-lg border border-line bg-bg p-1 shadow-lg">
        {otherLanguages().map((language) => (
          <li key={language.locale}>
            <LanguageAnchor
              language={language}
              className="flex min-h-9 items-center rounded-md px-3 text-sm text-tx-2 transition-colors duration-150 ease-out hover:bg-s2 hover:text-tx"
            />
          </li>
        ))}
      </ul>
    </details>
  );
}
