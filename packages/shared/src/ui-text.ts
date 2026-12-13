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

type Translator = (text: string, context?: string) => string;

const identity: Translator = (text) => text;

let translator: Translator = identity;

/**
 * Marks a pt-BR literal for extraction. Returns it unchanged. A second literal
 * is the translation context, for a word that means different things in
 * different places ("Recebido": a payment, an instrument); read it back with
 * the same context (`translateUiText(text, context)`, or a vocabulary's
 * `labelContext`).
 */
export function uiText(text: string, context?: string): string {
  void context;
  return text;
}

/** The text in the active locale, or the text itself (server, no translation). */
export function translateUiText(text: string, context?: string): string {
  return translator(text, context);
}

/** Called by `@calibra-facil/i18n` when a browser app activates a locale. */
export function installUiTextTranslator(next: Translator | null): void {
  translator = next ?? identity;
}

/**
 * A label map whose every read is in the active locale: the same keys as
 * `record`, each a getter that passes the marked text through
 * {@link translateUiText}. Mark the values with {@link uiText} where the map
 * is declared; the readers (`LABELS[key]`, `Object.entries(LABELS)`) need no
 * change.
 */
export function uiTextRecord<T extends Readonly<Record<string, string>>>(
  record: T,
): { readonly [K in keyof T]: string } {
  const translated: { readonly [K in keyof T]: string } = { ...record };
  for (const [key, text] of Object.entries(record)) {
    Object.defineProperty(translated, key, {
      enumerable: true,
      get: () => translateUiText(text),
    });
  }
  return translated;
}

/**
 * Select or filter options whose `label` is read in the active locale: each
 * option is copied with a `label` getter over {@link translateUiText}. Mark
 * the labels with {@link uiText} where the list is declared.
 */
export function uiTextOptions<T extends { readonly label: string }>(
  options: readonly T[],
): ReadonlyArray<Omit<T, "label"> & { readonly label: string }> {
  return options.map((option) => {
    const text = option.label;
    const translated: Omit<T, "label"> & { readonly label: string } = {
      ...option,
    };
    Object.defineProperty(translated, "label", {
      enumerable: true,
      get: () => translateUiText(text),
    });
    return translated;
  });
}
