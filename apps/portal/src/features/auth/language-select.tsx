import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { changeLocale } from "@calibra-facil/i18n/activate";
import { LOCALES, LOCALE_NAMES, isLocale } from "@calibra-facil/i18n/locales";
import {
  NativeSelect,
  NativeSelectOption,
} from "@calibra-facil/ui/native-select";

export function LanguageSelect() {
  return (
    <NativeSelect
      size="sm"
      aria-label={t`Idioma`}
      value={i18n.locale}
      onChange={(event) => {
        const value = event.target.value;
        if (isLocale(value) && value !== i18n.locale) changeLocale(value);
      }}
    >
      {LOCALES.map((locale) => (
        <NativeSelectOption key={locale} value={locale} lang={locale}>
          {LOCALE_NAMES[locale]}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
