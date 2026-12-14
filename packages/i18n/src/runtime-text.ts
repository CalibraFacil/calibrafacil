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

export function translateText(text: string, context?: string): string {
  const id = messageId(text, context);
  return id in i18n.messages ? i18n._(id) : text;
}
