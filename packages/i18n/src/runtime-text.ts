import { i18n } from "@lingui/core";
import { generateMessageId } from "@lingui/message-utils/generateMessageId";

const ids = new Map<string, string>();

function messageId(text: string, context: string | undefined): string {
  const key = context === undefined ? text : `${context}\u0004${text}`;
  const cached = ids.get(key);
  if (cached !== undefined) return cached;
  const id = generateMessageId(text, context);
  ids.set(key, id);
  return id;
}

/**
 * pt-BR text that reached the screen at run time, in the active locale: the
 * `uiText` vocabulary of the shared packages (see
 * `@calibra-facil/shared/ui-text`). Lingui keys a message by a hash of its
 * source text, so the text finds its translation when it was extracted
 * (`gen:ui-text` puts every `uiText` literal in the catalog); anything else
 * comes back unchanged, in pt-BR.
 */
export function translateText(text: string, context?: string): string {
  const id = messageId(text, context);
  return id in i18n.messages ? i18n._(id) : text;
}
