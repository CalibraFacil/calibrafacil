import { i18n } from "@lingui/core";
import { generateMessageId } from "@lingui/message-utils/generateMessageId";

const ids = new Map<string, string>();

function messageId(text: string): string {
  const cached = ids.get(text);
  if (cached !== undefined) return cached;
  const id = generateMessageId(text);
  ids.set(text, id);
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
export function translateText(text: string): string {
  const id = messageId(text);
  return id in i18n.messages ? i18n._(id) : text;
}
