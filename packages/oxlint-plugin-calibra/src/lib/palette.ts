const PALETTE_NAMES =
  "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone";

const RAW_PALETTE_CLASS = new RegExp(
  `(?<![A-Za-z0-9_-])(?:text|bg|border|ring)-(?:${PALETTE_NAMES})-\\d{2,3}(?![A-Za-z0-9_])`,
  "g",
);

export function countRawPaletteClasses(sourceText: string): number {
  return sourceText.match(RAW_PALETTE_CLASS)?.length ?? 0;
}

export const FEATURES_PATTERN = /(^|\/)apps\/(web|portal)\/src\/features\//;
