import { i18n } from "@lingui/core";
import type { Locale as DateFnsLocale } from "date-fns";
import { de, enUS, es, fr, frCA, it, nl, pl, pt, ptBR } from "date-fns/locale";

export function dateFnsLocale(): DateFnsLocale {
  switch (i18n.locale) {
    case "en":
      return enUS;
    case "fr-CA":
      return frCA;
    case "fr-FR":
      return fr;
    case "es":
      return es;
    case "de":
      return de;
    case "it":
      return it;
    case "nl":
      return nl;
    case "pl":
      return pl;
    case "pt-PT":
      return pt;
    default:
      return ptBR;
  }
}
