import { setupI18n } from "@lingui/core";
import { compileMessage } from "@lingui/message-utils/compileMessage";
import {
  cloneElement,
  createElement,
  Fragment,
  type ReactElement,
  type ReactNode,
} from "react";
import { SOURCE_LOCALE, type Locale } from "@calibra-facil/i18n/locales";
import {
  createPoCatalogReader,
  vocabularyText,
} from "@calibra-facil/i18n/po-catalog";
import { formatLocaleFor } from "@calibra-facil/i18n/resolve";
import {
  formatCalendarDate,
  formatInstant,
  formatMoney,
  withFormatLocale,
} from "@calibra-facil/shared/format";

export type EmailLocale = Locale;

export const DEFAULT_EMAIL_LOCALE: EmailLocale = SOURCE_LOCALE;

type EmailTextValues = Readonly<
  Record<string, string | number | null | undefined>
>;

type RichElement = ReactElement<{ children?: ReactNode }>;

export type EmailText = {
  locale: EmailLocale;
  formatLocale: string;
  t: (message: string, values?: EmailTextValues) => string;
  rich: (
    message: string,
    values: EmailTextValues,
    elements: readonly RichElement[],
  ) => ReactNode;
  vocabulary: (text: string, context?: string) => string;
  day: (value: string | Date, timeZone?: string) => string;
  instantDay: (value: string | Date, timeZone?: string) => string;
  money: (cents: number | null | undefined, currency?: string) => string;
};

const readEmailCatalog = createPoCatalogReader(
  (locale) => new URL(`./locales/${locale}.po`, import.meta.url),
);

const TAG = /<(\d+)>([\s\S]*?)<\/\1>|<(\d+)\/>/g;

function withElements(text: string, elements: readonly RichElement[]) {
  const parts: ReactNode[] = [];
  let last = 0;
  let index = 0;
  for (const match of text.matchAll(TAG)) {
    const start = match.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    const element = elements[Number(match[1] ?? match[3])];
    if (element) {
      parts.push(
        match[1] === undefined
          ? cloneElement(element, { key: index })
          : cloneElement(element, { key: index }, match[2]),
      );
    } else {
      parts.push(match[2] ?? "");
    }
    index += 1;
    last = start + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return createElement(Fragment, null, ...parts);
}

const texts = new Map<Locale, EmailText>();

export function emailText(locale: EmailLocale): EmailText {
  const cached = texts.get(locale);
  if (cached) return cached;
  const formatLocale = formatLocaleFor(locale);
  const i18n = setupI18n({
    locale: formatLocale,
    messages: { [formatLocale]: {} },
  });
  i18n.setMessagesCompiler(compileMessage);
  const t = (message: string, values: EmailTextValues = {}): string =>
    i18n._({
      id: message,
      message: readEmailCatalog(locale, message) ?? message,
      values,
    });
  const created: EmailText = {
    locale,
    formatLocale,
    t,
    rich: (message, values, elements) =>
      withElements(t(message, values), elements),
    vocabulary: (text, context) => vocabularyText(locale, text, context),
    day: (value, timeZone) =>
      withFormatLocale(formatLocale, () =>
        formatCalendarDate(value, "date", timeZone ? { timeZone } : {}),
      ),
    instantDay: (value, timeZone) =>
      withFormatLocale(formatLocale, () =>
        formatInstant(value, "date", timeZone ? { timeZone } : {}),
      ),
    money: (cents, currency) =>
      withFormatLocale(formatLocale, () => formatMoney(cents, currency)),
  };
  texts.set(locale, created);
  return created;
}
