const COMBINING_MARKS = /[̀-ͯ]/g;

export function foldCatalogText(text: string): string {
  return text.normalize("NFD").replace(COMBINING_MARKS, "").toLowerCase();
}

export function catalogKey(text: string): string {
  return foldCatalogText(text)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function compactKey(text: string): string {
  return catalogKey(text).replaceAll(" ", "");
}

export function hasWildcard(name: string, family: boolean): boolean {
  if (/\.{3}|…/.test(name)) return true;
  return family ? /x{2,}/i.test(name) : /x{3,}/i.test(name);
}

function isStemSeparator(char: string): boolean {
  return /[\s\-_/.]/.test(char);
}

function trailingWildcardStart(name: string): number {
  if (name.endsWith("...")) return name.length - 3;
  if (name.endsWith("…")) return name.length - 1;
  let start = name.length;
  while (start > 0 && /x/i.test(name.charAt(start - 1))) start -= 1;
  return name.length - start >= 2 ? start : -1;
}

function withoutTrailingWildcard(name: string): string {
  let start = trailingWildcardStart(name);
  if (start < 0) return name;
  while (start > 0 && isStemSeparator(name.charAt(start - 1))) start -= 1;
  return name.slice(0, start);
}

export function familyStem(name: string): string {
  if (!hasWildcard(name, true)) return name;
  const trimmed = withoutTrailingWildcard(name);
  const stem = trimmed
    .replace(/\.{3}|…|x{2,}/gi, "…")
    .replace(/\s+/g, " ")
    .trim();
  return stem.replaceAll("…", "").length > 0 ? stem : name;
}

export function familyPattern(name: string, family: boolean): string | null {
  const marked = foldCatalogText(name)
    .replaceAll("#", "")
    .replace(/\.{3}|…/g, "#")
    .replace(family ? /x{2,}/g : /x{3,}/g, "#")
    .replace(/[^a-z0-9#]+/g, "");
  const fixed = marked.replaceAll("#", "");
  if (fixed.length === 0) return null;
  if (fixed.length === 1) {
    return family && /^[a-z]#?$/.test(marked)
      ? `^${fixed}[0-9][a-z0-9]*$`
      : null;
  }
  const body = marked.replace(/#+/g, "[a-z0-9]*");
  const open = marked.includes("#") ? "" : "[a-z0-9]*";
  return `^${body}${open}$`;
}

export function approvalName(number: number, year: number): string {
  return `Portaria Inmetro ${number}/${year}`;
}

export function pamPdfUrl(seqAto: number): string {
  return `http://sistema-sil.inmetro.gov.br/pam/PAM${String(seqAto).padStart(6, "0")}.pdf`;
}

export function brandId(key: string): string {
  return `b-${key}`;
}

export function manufacturerId(name: string): string {
  return `f-${compactKey(name)}`;
}

export function modelId(brandKey: string, name: string): string {
  return `m-${brandKey}-${compactKey(name)}`;
}

export function approvalId(seqAto: number): string {
  return `a-${seqAto}`;
}

export function searchText(names: readonly (string | null | undefined)[]) {
  const present = names.filter(
    (name): name is string => typeof name === "string" && name.trim() !== "",
  );
  const spaced = present.map(catalogKey);
  const compact = present
    .map(compactKey)
    .filter((key, index) => key !== spaced[index]);
  return [...new Set([...spaced, ...compact])].join(" | ");
}
