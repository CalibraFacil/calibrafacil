import {
  DEFAULT_CERTIFICATE_LANGUAGE,
  certificateLanguageParts,
  type CertificateLanguage,
  type CertificateTextLanguage,
} from "@calibra-facil/shared/certificate-language";

import { de } from "./de.js";
import { en } from "./en.js";
import { es } from "./es.js";
import { frCA } from "./fr-CA.js";
import { frFR } from "./fr-FR.js";
import { it } from "./it.js";
import { nl } from "./nl.js";
import { pl } from "./pl.js";
import { ptBR, type CertificateMessages } from "./pt-BR.js";
import { ptPT } from "./pt-PT.js";
import { TEXT_BEFORE_LAYOUT_1_7 } from "./before-layout-1-7.js";

export type { CertificateMessageKey, CertificateMessages } from "./pt-BR.js";

export const CERTIFICATE_MESSAGES: Record<
  CertificateTextLanguage,
  CertificateMessages
> = {
  "pt-BR": ptBR,
  en,
  "fr-CA": frCA,
  es,
  "es-MX": es,
  de,
  "fr-FR": frFR,
  it,
  nl,
  pl,
  "pt-PT": ptPT,
};

export type CertificateTextRevision = "before-1.7" | "current";

function messagesIn(
  language: CertificateTextLanguage,
  revision: CertificateTextRevision,
): CertificateMessages {
  const current = CERTIFICATE_MESSAGES[language];
  const earlier =
    revision === "before-1.7" ? TEXT_BEFORE_LAYOUT_1_7[language] : undefined;
  return earlier ? { ...current, ...earlier } : current;
}

export function certificateTextChangedSince(
  language: CertificateLanguage | null | undefined,
  revision: CertificateTextRevision,
): boolean {
  if (revision === "current") return false;
  const { primary, secondary } = certificateLanguageParts(
    language ?? DEFAULT_CERTIFICATE_LANGUAGE,
  );
  return [primary, secondary].some(
    (part) => part !== null && TEXT_BEFORE_LAYOUT_1_7[part] !== undefined,
  );
}

export function certificateMessages(
  language: CertificateLanguage | null | undefined,
  revision: CertificateTextRevision = "current",
): CertificateMessages {
  return messagesIn(
    certificateLanguageParts(language ?? DEFAULT_CERTIFICATE_LANGUAGE).primary,
    revision,
  );
}

export function secondaryCertificateMessages(
  language: CertificateLanguage | null | undefined,
  revision: CertificateTextRevision = "current",
): CertificateMessages | null {
  const { secondary } = certificateLanguageParts(
    language ?? DEFAULT_CERTIFICATE_LANGUAGE,
  );
  return secondary ? messagesIn(secondary, revision) : null;
}

const PLACEHOLDER = /\{(\w+)\}/g;

export function messagePlaceholders(template: string): string[] {
  return [...template.matchAll(PLACEHOLDER)].map((match) => match[1] ?? "");
}

export function fillMessage(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(PLACEHOLDER, (_, name: string) => {
    const value = values[name];
    if (value === undefined) {
      throw new Error(`Certificate message is missing the value of {${name}}`);
    }
    return String(value);
  });
}
