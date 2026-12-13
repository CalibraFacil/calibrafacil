import { i18n } from "@lingui/core";
import type { Locale as DateFnsLocale } from "date-fns";
import { enUS, ptBR } from "date-fns/locale";

/**
 * The date-fns locale of the active UI language, for the few places that
 * format through date-fns (relative times, the calendar). Everything else
 * formats through `@calibra-facil/shared/format`.
 */
export function dateFnsLocale(): DateFnsLocale {
  return i18n.locale === "en" ? enUS : ptBR;
}
