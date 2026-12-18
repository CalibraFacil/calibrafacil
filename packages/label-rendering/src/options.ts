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
