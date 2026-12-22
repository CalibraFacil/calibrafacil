import type { DocumentTextLanguage } from "@calibra-facil/shared/document-language";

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
import type { MethodValidationRecordMessages } from "./types.js";

export type { MethodValidationRecordMessages } from "./types.js";

export const METHOD_VALIDATION_RECORD_MESSAGES: Record<
  DocumentTextLanguage,
  MethodValidationRecordMessages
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
