const WINDOWS_RESERVED_NAMES = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  ...Array.from({ length: 9 }, (_, index) => `com${index + 1}`),
  ...Array.from({ length: 9 }, (_, index) => `lpt${index + 1}`),
]);

const MAX_STEM_BYTES = 180;

export function buildSupportBundleFileName(now: Date = new Date()): string {
  const stamp = now.toISOString().replace(/[:.]/g, "-");

  return `${finalizeStem(`calibrafacil-suporte_${stamp}`, "calibrafacil-suporte")}.json`;
}

export function finalizeStem(stem: string, fallback: string): string {
  const trimmed = truncateToBytes(stem, MAX_STEM_BYTES).replace(/[.\s]+$/, "");
  if (!trimmed) return fallback;

  if (WINDOWS_RESERVED_NAMES.has(trimmed.toLowerCase())) {
    return `${trimmed}-arquivo`;
  }

  return trimmed;
}

export function truncateToBytes(value: string, maxBytes: number): string {
  const encoder = new TextEncoder();
  if (encoder.encode(value).length <= maxBytes) return value;

  let result = "";
  let used = 0;

  for (const character of value) {
    const size = encoder.encode(character).length;
    if (used + size > maxBytes) break;

    result += character;
    used += size;
  }

  return result;
}
