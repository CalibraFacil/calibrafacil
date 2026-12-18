import type { PrinterDpi, PrinterLanguage } from "@calibra-facil/schemas";

export type { PrinterLanguage } from "@calibra-facil/schemas";

export interface LabelText {
  calibrated: string;
  tag: string;
  date: string;
}

export interface LabelInput {
  certNumber: string;
  labName: string;
  assetTag: string;
  calibrationDateText: string;
  verifyUrl: string;
  accreditationText?: string | null;
  text: LabelText;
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
