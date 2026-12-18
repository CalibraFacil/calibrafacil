import {
  canonicalDecimalText,
  decimalTextFault,
  isDecimalText,
  type DecimalText,
} from "@calibra-facil/math-engine/client";

export type DecimalRefusalReason =
  | "not_a_number"
  | "not_finite"
  | "syntax"
  | "too_long"
  | "exponent";

export type DecimalReading =
  | { readonly ok: true; readonly text: DecimalText }
  | { readonly ok: false; readonly reason: DecimalRefusalReason };

export function readDecimal(value: unknown): DecimalReading {
  let written: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false, reason: "not_finite" };
    written = String(value);
  } else if (typeof value === "string") {
    written = value;
  } else {
    return { ok: false, reason: "not_a_number" };
  }
  const fault = decimalTextFault(written);
  if (fault !== undefined) return { ok: false, reason: fault.reason };
  const canonical = canonicalDecimalText(written);
  if (canonical === undefined) return { ok: false, reason: "syntax" };
  return { ok: true, text: canonical };
}

export function decimalOf(value: unknown): DecimalText | null {
  const reading = readDecimal(value);
  return reading.ok ? reading.text : null;
}

export function writtenFigureOf(value: unknown): string | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }
  if (typeof value === "string" && isDecimalText(value)) return value;
  return null;
}
