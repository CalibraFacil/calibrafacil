import { isLocale } from "@calibra-facil/i18n/locales";
import { matchLanguageTag } from "@calibra-facil/i18n/resolve";
import { documentTextLanguage } from "@calibra-facil/shared/document-language";
import { resolveDocumentLanguage } from "@calibra-facil/shared/document-language-resolution";
import { DEFAULT_EMAIL_LOCALE, type EmailLocale } from "./i18n";

export function storedEmailLocale(value: unknown): EmailLocale | null {
  return isLocale(value) ? value : null;
}

export function acceptLanguageLocale(
  header: string | null | undefined,
): EmailLocale | null {
  if (!header) return null;
  const tags = header
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const quality = params
        .map((param) => /^\s*q=([0-9.]+)\s*$/.exec(param)?.[1])
        .find((value) => value !== undefined);
      return { tag: tag.trim(), quality: quality ? Number(quality) : 1, index };
    })
    .filter(({ tag, quality }) => tag !== "" && tag !== "*" && quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index)
    .map(({ tag }) => tag);
  for (const tag of tags) {
    const locale = matchLanguageTag(tag);
    if (locale) return locale;
  }
  return null;
}

export type LabLanguageSignals = {
  labCertificateLanguage?: unknown;
  labCountry?: string | null;
};

export function labEmailLocale(lab: LabLanguageSignals): EmailLocale {
  return documentTextLanguage(
    resolveDocumentLanguage({
      labCertificateLanguage: lab.labCertificateLanguage,
      labCountry: lab.labCountry ?? null,
    }),
  );
}

export function customerEmailLocale(
  signals: LabLanguageSignals & { customerCertificateLanguage?: unknown },
): EmailLocale {
  return documentTextLanguage(
    resolveDocumentLanguage({
      customerCertificateLanguage: signals.customerCertificateLanguage,
      labCertificateLanguage: signals.labCertificateLanguage,
      labCountry: signals.labCountry ?? null,
    }),
  );
}

export function firstEmailLocale(
  ...candidates: readonly (EmailLocale | null | undefined)[]
): EmailLocale {
  for (const candidate of candidates) {
    if (candidate) return candidate;
  }
  return DEFAULT_EMAIL_LOCALE;
}
