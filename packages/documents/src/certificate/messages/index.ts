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

export function certificateMessages(
  language: CertificateLanguage | null | undefined,
): CertificateMessages {
  return CERTIFICATE_MESSAGES[
    certificateLanguageParts(language ?? DEFAULT_CERTIFICATE_LANGUAGE).primary
  ];
}

export function secondaryCertificateMessages(
  language: CertificateLanguage | null | undefined,
): CertificateMessages | null {
  const { secondary } = certificateLanguageParts(
    language ?? DEFAULT_CERTIFICATE_LANGUAGE,
  );
  return secondary ? CERTIFICATE_MESSAGES[secondary] : null;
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
