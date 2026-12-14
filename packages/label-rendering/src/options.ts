import type { PrinterDpi, PrinterLanguage } from "@calibra-facil/schemas";

import type { LabelRenderOptions } from "./types";

function defaultLabelDimensions(dpi: PrinterDpi): {
  widthDots: number;
  heightDots: number;
} {
  return dpi === 300
    ? { widthDots: 591, heightDots: 354 }
    : { widthDots: 400, heightDots: 240 };
}

export function defaultRenderOptions(
  language: PrinterLanguage,
  dpi: PrinterDpi,
): LabelRenderOptions {
  return {
    language,
    dpi,
    darkness: 15,
    speed: 4,
    ...defaultLabelDimensions(dpi),
    offsets: { xDots: 0, yDots: 0 },
  };
}

export function formatLabelDate(value: Date | string | null): string {
  if (value === null || value === "") return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value : "";
  }
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getUTCFullYear()}`;
}
