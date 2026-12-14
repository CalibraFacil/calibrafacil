import type { PrinterLanguage } from "@calibra-facil/schemas";

import { tsplRenderer } from "./tspl/renderer";
import type { LabelInput, LabelRenderer, LabelRenderOptions } from "./types";
import { zplRenderer } from "./zpl/renderer";

const RENDERERS: Record<PrinterLanguage, LabelRenderer> = {
  zpl: zplRenderer,
  tspl: tsplRenderer,
};

export function getRenderer(language: PrinterLanguage): LabelRenderer {
  return RENDERERS[language];
}

export function renderLabel(
  input: LabelInput,
  options: LabelRenderOptions,
): string {
  return getRenderer(options.language).renderLabel(input, options);
}

export function renderTestLabel(options: LabelRenderOptions): string {
  return getRenderer(options.language).renderTestLabel(options);
}
