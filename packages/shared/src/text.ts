export function foldText(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function slugify(
  value: string,
  maxLength = Number.POSITIVE_INFINITY,
): string {
  return foldText(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, maxLength)
    .replace(/-$/, "");
}

export function capitalizesNouns(locale: string): boolean {
  return locale === "de" || locale.startsWith("de-");
}

export function lowercaseInSentence(value: string, locale: string): string {
  return capitalizesNouns(locale) ? value : value.toLocaleLowerCase(locale);
}
