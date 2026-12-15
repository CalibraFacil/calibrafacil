import {
  documentTextLanguage,
  type DocumentLanguage,
  type DocumentTextLanguage,
} from "@calibra-facil/shared/document-language";

import { de } from "./de.js";
import { en } from "./en.js";
import { es } from "./es.js";
import { frCA } from "./fr-CA.js";
import { frFR } from "./fr-FR.js";
import { it } from "./it.js";
import { nl } from "./nl.js";
import { pl } from "./pl.js";
import { ptBR } from "./pt-BR.js";
import { ptPT } from "./pt-PT.js";
import type { ServiceOrderDocumentMessages } from "./types.js";

export const SERVICE_ORDER_DOCUMENT_MESSAGES: Record<
  DocumentTextLanguage,
  ServiceOrderDocumentMessages
> = {
  "pt-BR": ptBR,
  en,
  es,
  "fr-CA": frCA,
  "fr-FR": frFR,
  de,
  it,
  nl,
  pl,
  "pt-PT": ptPT,
};

export function serviceOrderDocumentMessages(
  language: DocumentLanguage,
): ServiceOrderDocumentMessages {
  return SERVICE_ORDER_DOCUMENT_MESSAGES[documentTextLanguage(language)];
}
