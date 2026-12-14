import { escapeZplField } from "./escape";

type ZplOrientation = "N" | "R" | "I" | "B";
type QrErrorCorrection = "L" | "M" | "Q" | "H";

export function startLabel(): string {
  return "^XA";
}

export function endLabel(): string {
  return "^XZ";
}

export function setEncodingUtf8(): string {
  return "^CI28";
}

export function setLabelDimensions(
  widthDots: number,
  heightDots: number,
): string {
  return `^PW${Math.round(widthDots)}^LL${Math.round(heightDots)}`;
}

export function setDarkness(darkness: number): string {
  const clamped = Math.min(30, Math.max(0, Math.round(darkness)));
  return `~SD${String(clamped).padStart(2, "0")}`;
}

export function setPrintSpeed(speed: number): string {
  return `^PR${Math.round(speed)}`;
}

export function setLabelHome(xDots: number, yDots: number): string {
  return `^LH${Math.round(xDots)},${Math.round(yDots)}`;
}

export interface TextFieldOptions {
  x: number;
  y: number;
  fontHeight: number;
  fontWidth: number;
  text: string;
  font?: string;
  orientation?: ZplOrientation;
}

export function textField(options: TextFieldOptions): string {
  const font = options.font ?? "0";
  const orientation = options.orientation ?? "N";
  const x = Math.round(options.x);
  const y = Math.round(options.y);
  const height = Math.round(options.fontHeight);
  const width = Math.round(options.fontWidth);
  return `^FO${x},${y}^A${font}${orientation},${height},${width}^FH^FD${escapeZplField(
    options.text,
  )}^FS`;
}

export interface QrFieldOptions {
  x: number;
  y: number;
  magnification: number;
  data: string;
  model?: 1 | 2;
  errorCorrection?: QrErrorCorrection;
  orientation?: ZplOrientation;
}

export function qrField(options: QrFieldOptions): string {
  const model = options.model ?? 2;
  const orientation = options.orientation ?? "N";
  const errorCorrection = options.errorCorrection ?? "M";
  const magnification = Math.min(
    10,
    Math.max(1, Math.round(options.magnification)),
  );
  const x = Math.round(options.x);
  const y = Math.round(options.y);
  return `^FO${x},${y}^BQ${orientation},${model},${magnification}^FH^FD${errorCorrection}A,${escapeZplField(
    options.data,
  )}^FS`;
}
