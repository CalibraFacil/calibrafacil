import { i18n, type Messages } from "@lingui/core";
import { setFormatLocale } from "@calibra-facil/shared/format";
import { installUiTextTranslator } from "@calibra-facil/shared/ui-text";
import { LOCALE_STORAGE_KEY } from "@calibra-facil/shared/client-storage-keys";
import { SOURCE_LOCALE, type Locale } from "./locales";
import { resolveLocale } from "./resolve";
import { translateText } from "./runtime-text";

/** Loads one package's compiled catalog for a locale (a `.po` import). */
export type CatalogLoader = (locale: Locale) => Promise<{ messages: Messages }>;

/**
 * Loads every catalog the app is made of (the app's own, `@calibra-facil/ui`'s,
 * the shared vocabulary's) and activates `locale`: Lingui's global `i18n`, the
 * shared number and date formatters, the shared vocabulary's translator and
 * `<html lang>`.
 *
 * Called once, before the first render. A language change stores the choice
 * and reloads the page ({@link changeLocale}), so no string rendered in the
 * old language survives in a memoized value or a query cache.
 */
export async function activateLocale(
  locale: Locale,
  loaders: readonly CatalogLoader[],
): Promise<void> {
  const catalogs = await Promise.all(loaders.map((load) => load(locale)));
  const messages: Messages = {};
  for (const catalog of catalogs) Object.assign(messages, catalog.messages);
  i18n.loadAndActivate({ locale, messages });
  setFormatLocale(locale);
  installUiTextTranslator(locale === SOURCE_LOCALE ? null : translateText);
  if (typeof document !== "undefined") {
    document.documentElement.lang = locale;
  }
}

function readStoredLocale(): string | null {
  try {
    return globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** The locale this browser starts in (stored choice, browser languages, pt-BR). */
export function initialLocale(): Locale {
  return resolveLocale({
    stored: readStoredLocale(),
    languages:
      typeof navigator === "undefined" ? [] : (navigator.languages ?? []),
  });
}

/** Stores the person's choice and reloads the page in it. */
export function changeLocale(locale: Locale): void {
  try {
    globalThis.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Storage blocked (private mode): the reload still resolves from the
    // browser languages, and the choice lasts only until then.
  }
  globalThis.location?.reload();
}
