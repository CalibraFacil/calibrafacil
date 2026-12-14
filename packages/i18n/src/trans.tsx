import { i18n } from "@lingui/core";
import { TransNoContext, type TransProps } from "@lingui/react/server";

const lingui = { i18n };

export function Trans(props: TransProps) {
  return <TransNoContext {...props} lingui={lingui} />;
}

const translate: typeof i18n._ = i18n._.bind(i18n);

export function useLingui() {
  return { i18n, _: translate };
}
