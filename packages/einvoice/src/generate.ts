import { serializeCii } from "./cii.js";
import {
  EINVOICE_FORMAT_SPECS,
  einvoiceFileName,
  einvoiceFormatsForCountry,
  einvoiceMimeType,
  type EInvoiceFormat,
} from "./formats.js";
import { buildEInvoice } from "./map.js";
import type { EInvoice } from "./model.js";
import type { EInvoiceProblem } from "./problems.js";
import type { EInvoiceSource } from "./source.js";
import { serializeUbl } from "./ubl.js";

export type EInvoiceXml =
  | {
      ok: true;
      format: EInvoiceFormat;
      invoice: EInvoice;
      xml: string;
      fileName: string;
      mimeType: string;
    }
  | { ok: false; format: EInvoiceFormat; problems: EInvoiceProblem[] };

export function serializeEInvoice(
  invoice: EInvoice,
  format: EInvoiceFormat,
): string {
  return EINVOICE_FORMAT_SPECS[format].syntax === "ubl"
    ? serializeUbl(invoice, format)
    : serializeCii(invoice, format);
}

export function generateEInvoiceXml(
  source: EInvoiceSource,
  format: EInvoiceFormat,
): EInvoiceXml {
  const built = buildEInvoice(source, format);
  if (!built.invoice) {
    return { ok: false, format, problems: built.problems };
  }
  return {
    ok: true,
    format,
    invoice: built.invoice,
    xml: serializeEInvoice(built.invoice, format),
    fileName: einvoiceFileName(format, source.number),
    mimeType: einvoiceMimeType(format),
  };
}

export type EInvoiceOption = {
  format: EInvoiceFormat;
  problems: EInvoiceProblem[];
};

export function einvoiceOptions(
  source: EInvoiceSource,
  sellerCountry: string | null,
): EInvoiceOption[] {
  return einvoiceFormatsForCountry(sellerCountry).map((format) => ({
    format,
    problems: buildEInvoice(source, format).problems,
  }));
}
