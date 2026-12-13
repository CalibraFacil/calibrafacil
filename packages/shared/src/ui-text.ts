/**
 * pt-BR text that shared code hands to a screen: status labels, role names,
 * other domain vocabulary. The apps translate it with Lingui; this package
 * cannot (it runs on the server too, under Bun, with no macro transform).
 *
 * - {@link uiText} marks a literal where it is declared. It returns the text
 *   unchanged; `pnpm --filter @calibra-facil/i18n gen:ui-text` collects every
 *   `uiText("...")` literal into the i18n catalog, so each one gets a
 *   translation.
 * - {@link translateUiText} is called where the text is read (a vocabulary's
 *   `label()`). It is the identity until a browser app activates a locale and
 *   installs its translator, so the server (PDF certificates, e-mails, the
 *   API) always reads pt-BR.
 *
 * Mark, then translate on read: a module-level constant is built before any
 * locale is active, so translating it where it is declared would freeze it in
 * pt-BR.
 */

type Translator = (text: string) => string;

const identity: Translator = (text) => text;

let translator: Translator = identity;

/** Marks a pt-BR literal for extraction. Returns it unchanged. */
export function uiText(text: string): string {
  return text;
}

/** The text in the active locale, or the text itself (server, no translation). */
export function translateUiText(text: string): string {
  return translator(text);
}

/** Called by `@calibra-facil/i18n` when a browser app activates a locale. */
export function installUiTextTranslator(next: Translator | null): void {
  translator = next ?? identity;
}
