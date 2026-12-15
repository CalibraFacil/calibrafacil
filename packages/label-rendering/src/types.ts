import type { PrinterDpi, PrinterLanguage } from "@calibra-facil/schemas";

export type { PrinterLanguage } from "@calibra-facil/schemas";

export interface LabelInput {
  certNumber: string;
  labName: string;
  assetTag: string;
  calibrationDate: Date | string | null;
  verifyUrl: string;
  accreditationText?: string | null;
}

export interface LabelRenderOptions {
  language: PrinterLanguage;
  dpi: PrinterDpi;
  darkness: number;
  speed: number;
  widthDots: number;
  heightDots: number;
  offsets: { xDots: number; yDots: number };
}

export interface LabelRenderer {
  readonly language: PrinterLanguage;
  renderLabel(input: LabelInput, options: LabelRenderOptions): string;
  renderTestLabel(options: LabelRenderOptions): string;
}
