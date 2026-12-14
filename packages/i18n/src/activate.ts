import { i18n, type Messages } from "@lingui/core";
import { setFormatLocale } from "@calibra-facil/shared/format";
import { installUiTextTranslator } from "@calibra-facil/shared/ui-text";
import { LOCALE_STORAGE_KEY } from "@calibra-facil/shared/client-storage-keys";
import { SOURCE_LOCALE, type Locale } from "./locales";
import { formatLocaleFor, resolveLocale } from "./resolve";
import { translateText } from "./runtime-text";

export type CatalogLoader = (locale: Locale) => Promise<{ messages: Messages }>;

export async function activateLocale(
  locale: Locale,
  loaders: readonly CatalogLoader[],
): Promise<void> {
  const catalogs = await Promise.all(loaders.map((load) => load(locale)));
  const messages: Messages = {};
  for (const catalog of catalogs) Object.assign(messages, catalog.messages);
  const formatLocale = formatLocaleFor(locale, browserLanguages());
  i18n.loadAndActivate(
    formatLocale === locale
      ? { locale, messages }
      : { locale, locales: [formatLocale, locale], messages },
  );
  setFormatLocale(formatLocale);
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

function browserLanguages(): readonly string[] {
  return typeof navigator === "undefined" ? [] : (navigator.languages ?? []);
}

export function initialLocale(): Locale {
  return resolveLocale({
    stored: readStoredLocale(),
    languages: browserLanguages(),
  });
}

export function changeLocale(locale: Locale): void {
  try {
    globalThis.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {}
  globalThis.location?.reload();
}
