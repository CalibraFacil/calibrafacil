import { i18n } from "@lingui/core";
import { TransNoContext, type TransProps } from "@lingui/react/server";

/**
 * The runtime the `<Trans>` and `useLingui` macros compile to
 * (`runtimeConfigModule` in lingui.config.ts), in place of @lingui/react's.
 *
 * Both apps keep one global `i18n`, activated before the first render, and a
 * language change reloads the page; so nothing needs a React context to learn
 * the locale, and a component (or a test) renders without an `I18nProvider`.
 */
const lingui = { i18n };

export function Trans(props: TransProps) {
  return <TransNoContext {...props} lingui={lingui} />;
}

const translate: typeof i18n._ = i18n._.bind(i18n);

/** What `const { t } = useLingui()` (from `@lingui/react/macro`) reads. */
export function useLingui() {
  return { i18n, _: translate };
}
