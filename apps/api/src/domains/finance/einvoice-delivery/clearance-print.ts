import type { OrgDb } from "@calibra-facil/db/for-org";
import { einvoiceTransmission } from "@calibra-facil/db/schema";
import type { ClearancePrint } from "@calibra-facil/documents";
import {
  CFDI_CANCELLATION_REASON_NAMES,
  CFDI_PAYMENT_FORMS,
  CFDI_PAYMENT_METHOD_NAMES,
  CFDI_TAX_REGIMES,
  CFDI_USES,
  isCfdiCancellationReason,
  isCfdiPaymentMethod,
} from "@calibra-facil/shared/clearance";
import { and, desc, eq, inArray } from "drizzle-orm";

type Row = typeof einvoiceTransmission.$inferSelect;

function attribute(xml: string, element: string, name: string): string | null {
  const tag = new RegExp(`<(?:[A-Za-z0-9]+:)?${element}\\b[^>]*>`).exec(
    xml,
  )?.[0];
  if (!tag) return null;
  const value = new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
  return value === undefined ? null : value;
}

function named(
  catalog: readonly { code: string; name: string }[],
  code: string | null,
): string | null {
  if (!code) return null;
  const entry = catalog.find((candidate) => candidate.code === code);
  return entry ? `${code} - ${entry.name}` : code;
}

const KIND_NAMES: Readonly<Record<string, string>> = {
  I: "I - Ingreso",
  E: "E - Egreso",
  P: "P - Pago",
};

function cfdiPrint(row: Row): ClearancePrint | null {
  const xml = row.clearanceReceipt;
  if (!xml || !row.clearanceNumber) return null;
  const tfd = (name: string) => attribute(xml, "TimbreFiscalDigital", name);
  const comprobante = (name: string) => attribute(xml, "Comprobante", name);
  const stampedAt = tfd("FechaTimbrado");
  const provider = tfd("RfcProvCertif");
  const sealCfd = tfd("SelloCFD") ?? comprobante("Sello");
  const satCertificate = tfd("NoCertificadoSAT");
  const sealSat = tfd("SelloSAT");
  const legend = tfd("Leyenda");
  const tfdChain =
    stampedAt && provider && sealCfd && satCertificate
      ? `||1.1|${row.clearanceNumber}|${stampedAt}|${provider}|${legend ? `${legend}|` : ""}${sealCfd}|${satCertificate}||`
      : null;
  const method = comprobante("MetodoPago");
  const rows: ClearancePrint["rows"] = [
    { label: "Folio fiscal (UUID)", value: row.clearanceNumber },
    {
      label: "Tipo de comprobante",
      value:
        KIND_NAMES[comprobante("TipoDeComprobante") ?? ""] ??
        comprobante("TipoDeComprobante") ??
        "",
    },
    {
      label: "Régimen fiscal del emisor",
      value:
        named(CFDI_TAX_REGIMES, attribute(xml, "Emisor", "RegimenFiscal")) ??
        "",
    },
    {
      label: "Uso del CFDI",
      value: named(CFDI_USES, attribute(xml, "Receptor", "UsoCFDI")) ?? "",
    },
    {
      label: "Régimen fiscal del receptor",
      value:
        named(
          CFDI_TAX_REGIMES,
          attribute(xml, "Receptor", "RegimenFiscalReceptor"),
        ) ?? "",
    },
    {
      label: "Domicilio fiscal del receptor",
      value: attribute(xml, "Receptor", "DomicilioFiscalReceptor") ?? "",
    },
    {
      label: "Método de pago",
      value:
        method && isCfdiPaymentMethod(method)
          ? `${method} - ${CFDI_PAYMENT_METHOD_NAMES[method]}`
          : "",
    },
    {
      label: "Forma de pago",
      value: named(CFDI_PAYMENT_FORMS, comprobante("FormaPago")) ?? "",
    },
    {
      label: "Lugar de expedición",
      value: comprobante("LugarExpedicion") ?? "",
    },
    { label: "Exportación", value: comprobante("Exportacion") ?? "" },
    {
      label: "No. de serie del CSD del emisor",
      value: comprobante("NoCertificado") ?? "",
    },
    {
      label: "No. de serie del certificado del SAT",
      value: satCertificate ?? "",
    },
    { label: "Fecha y hora de certificación", value: stampedAt ?? "" },
    { label: "RFC del proveedor de certificación", value: provider ?? "" },
    { label: "Sello digital del CFDI", value: sealCfd ?? "", long: true },
    { label: "Sello digital del SAT", value: sealSat ?? "", long: true },
    {
      label: "Cadena original del complemento de certificación digital del SAT",
      value: tfdChain ?? "",
      long: true,
    },
  ];
  if (row.status === "CANCELLED" || row.status === "CANCEL_REQUESTED") {
    const reason = row.cancelReason;
    rows.push({
      label:
        row.status === "CANCELLED" ? "Cancelado" : "Cancelación solicitada",
      value:
        reason && isCfdiCancellationReason(reason)
          ? `${reason} - ${CFDI_CANCELLATION_REASON_NAMES[reason]}`
          : "",
    });
  }
  return {
    title: "CFDI 4.0",
    legend: "Este documento es una representación impresa de un CFDI",
    rows: rows.filter((entry) => entry.value !== ""),
    verificationUrl: row.verificationUrl,
    qrLabel: null,
  };
}

function ksefPrint(row: Row): ClearancePrint | null {
  if (!row.verificationUrl) return null;
  const rows: ClearancePrint["rows"] = row.clearanceNumber
    ? [{ label: "Numer KSeF / KSeF number", value: row.clearanceNumber }]
    : [];
  return {
    title: "KSeF",
    legend: row.clearanceNumber
      ? "Faktura wystawiona w Krajowym Systemie e-Faktur (KSeF)"
      : "Faktura przesłana do KSeF, numer KSeF w trakcie nadawania",
    rows,
    verificationUrl: row.verificationUrl,
    qrLabel: row.clearanceNumber ?? "OFFLINE",
  };
}

export function clearancePrintOf(row: Row): ClearancePrint | null {
  return row.channel === "ksef" ? ksefPrint(row) : cfdiPrint(row);
}

export async function loadClearancePrint(
  o: OrgDb,
  organizationId: string,
  subject: { billingDocumentId: number } | { creditNoteId: number },
): Promise<ClearancePrint | null> {
  const [row] = await o
    .select()
    .from(einvoiceTransmission)
    .where(
      and(
        eq(einvoiceTransmission.organizationId, organizationId),
        "billingDocumentId" in subject
          ? eq(
              einvoiceTransmission.billingDocumentId,
              subject.billingDocumentId,
            )
          : eq(einvoiceTransmission.creditNoteId, subject.creditNoteId),
        inArray(einvoiceTransmission.channel, ["ksef", "cfdi"]),
        inArray(einvoiceTransmission.status, [
          "SUBMITTED",
          "CLEARED",
          "CANCEL_REQUESTED",
          "CANCELLED",
        ]),
      ),
    )
    .orderBy(desc(einvoiceTransmission.id))
    .limit(1);
  return row ? clearancePrintOf(row) : null;
}
