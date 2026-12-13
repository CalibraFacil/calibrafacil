import {
  DEFAULT_CERTIFICATE_LANGUAGE,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";

import { en } from "./en.js";
import { es } from "./es.js";
import { frCA } from "./fr-CA.js";
import { ptBR, type CertificateMessages } from "./pt-BR.js";

export type { CertificateMessageKey, CertificateMessages } from "./pt-BR.js";

export const CERTIFICATE_MESSAGES: Record<
  CertificateLanguage,
  CertificateMessages
> = {
  "pt-BR": ptBR,
  en,
  "fr-CA": frCA,
  es,
};

export function certificateMessages(
  language: CertificateLanguage | null | undefined,
): CertificateMessages {
  return CERTIFICATE_MESSAGES[language ?? DEFAULT_CERTIFICATE_LANGUAGE];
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
