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
import type {
  PrivacyDocumentLanguage,
  PrivacyDocumentMessages,
} from "./types.js";

export * from "./types.js";

export const PRIVACY_DOCUMENT_MESSAGES: Record<
  PrivacyDocumentLanguage,
  PrivacyDocumentMessages
> = {
  "pt-BR": ptBR,
  en,
  "fr-CA": frCA,
  es,
  de,
  "fr-FR": frFR,
  it,
  nl,
  pl,
  "pt-PT": ptPT,
};
