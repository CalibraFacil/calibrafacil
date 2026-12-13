import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { LanguagesIcon } from "lucide-react";

import { changeLocale } from "@calibra-facil/i18n/activate";
import { LOCALES, LOCALE_NAMES, isLocale } from "@calibra-facil/i18n/locales";

import {
  MenuGroup,
  MenuGroupLabel,
  MenuRadioGroup,
  MenuRadioItem,
} from "./menu";

/**
 * The language switch of an account menu. Each language is named in itself,
 * so a person who cannot read the current one still finds their own. Choosing
 * one stores it and reloads the page in it.
 */
export function LanguageMenuGroup() {
  return (
    <MenuGroup>
      <MenuGroupLabel className="flex items-center gap-1.5">
        <LanguagesIcon aria-hidden className="size-3.5" />
        {t`Idioma`}
      </MenuGroupLabel>
      <MenuRadioGroup
        value={i18n.locale}
        onValueChange={(value) => {
          if (isLocale(value) && value !== i18n.locale) changeLocale(value);
        }}
      >
        {LOCALES.map((locale) => (
          <MenuRadioItem
            key={locale}
            value={locale}
            lang={locale}
            closeOnClick={false}
          >
            {LOCALE_NAMES[locale]}
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </MenuGroup>
  );
}
