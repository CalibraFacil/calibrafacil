import type { DocumentTextLanguage } from "./document-language";

export const VERIFY_MARKER_TOKEN = "{{verify}}";

export const VERIFY_MARKER_TEXT = {
  "pt-BR": "[VERIFICAR]",
  "pt-PT": "[VERIFICAR]",
  en: "[VERIFY]",
  es: "[VERIFICAR]",
  "fr-CA": "[À VÉRIFIER]",
  "fr-FR": "[À VÉRIFIER]",
  de: "[PRÜFEN]",
  it: "[DA VERIFICARE]",
  nl: "[CONTROLEREN]",
  pl: "[DO SPRAWDZENIA]",
} as const satisfies Record<DocumentTextLanguage, string>;

const MARKER_TEXTS = [...new Set(Object.values(VERIFY_MARKER_TEXT))];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const MARKER_PATTERN = new RegExp(
  [VERIFY_MARKER_TOKEN, ...MARKER_TEXTS].map(escapeRegExp).join("|"),
  "gu",
);

export function verifyMarkerText(language: DocumentTextLanguage): string {
  return VERIFY_MARKER_TEXT[language];
}

export function withVerifyMarker(
  text: string,
  language: DocumentTextLanguage,
): string {
  return text.split(VERIFY_MARKER_TOKEN).join(VERIFY_MARKER_TEXT[language]);
}

export type VerifyMarkerPart =
  | { kind: "text"; text: string }
  | { kind: "marker" };

export function splitVerifyMarkers(text: string): VerifyMarkerPart[] {
  const parts: VerifyMarkerPart[] = [];
  let last = 0;
  for (const match of text.matchAll(MARKER_PATTERN)) {
    const start = match.index ?? 0;
    if (start > last)
      parts.push({ kind: "text", text: text.slice(last, start) });
    parts.push({ kind: "marker" });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
  return parts;
}

export function hasVerifyMarker(text: string): boolean {
  return splitVerifyMarkers(text).some((part) => part.kind === "marker");
}
