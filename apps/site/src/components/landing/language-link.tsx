import { t } from "@lingui/core/macro";
import { ChevronDownIcon, LanguagesIcon } from "lucide-react";

import { cn } from "@calibra-facil/ui/utils";

import {
  HOME_PATHS,
  HREFLANGS,
  SITE_LOCALES,
  pageLocale,
  type SiteLocale,
} from "@/i18n";

export const LANGUAGE_NAMES = {
  // oxlint-disable-next-line calibra/no-unlocalized-strings
  "pt-BR": "Português",
  en: "English",
  // oxlint-disable-next-line calibra/no-unlocalized-strings
  "fr-CA": "Français",
  // oxlint-disable-next-line calibra/no-unlocalized-strings
  es: "Español",
} as const satisfies Record<SiteLocale, string>;

type Language = { locale: SiteLocale; href: string; name: string };

function otherLanguages(): Language[] {
  const current = pageLocale();
  return SITE_LOCALES.filter((locale) => locale !== current).map((locale) => ({
    locale,
    href: HOME_PATHS[locale],
    name: LANGUAGE_NAMES[locale],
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

export function LanguageMenu({ className }: { className?: string }) {
  const current = pageLocale();
  const name = LANGUAGE_NAMES[current];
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
      <ul className="absolute right-0 z-50 mt-1 min-w-40 rounded-[10px] bg-s1 p-1 shadow-[var(--c-window-shadow)]">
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
