import { i18n } from "@lingui/core";
import type { Locale as DateFnsLocale } from "date-fns";
import { enUS, es, frCA, ptBR } from "date-fns/locale";

/**
 * The date-fns locale of the active UI language, for the few places that
 * format through date-fns (relative times, the calendar). Everything else
 * formats through `@calibra-facil/shared/format`.
 */
export function dateFnsLocale(): DateFnsLocale {
  switch (i18n.locale) {
    case "en":
      return enUS;
    case "fr-CA":
      return frCA;
    case "es":
      return es;
    default:
      return ptBR;
  }
}
