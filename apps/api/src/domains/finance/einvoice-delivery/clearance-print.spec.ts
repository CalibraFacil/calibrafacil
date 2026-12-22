import { describe, expect, it } from "vitest";
import { clearancePrintOf } from "./clearance-print";

type Row = Parameters<typeof clearancePrintOf>[0];

function row(overrides: Partial<Row>): Row {
  const now = new Date("2026-12-14T16:15:00Z");
  return {
    id: 1,
    publicId: "p",
    legalNumber: null,
    legalStatus: null,
    legalStatusCode: null,
    legalStatusAt: null,
    providerTaxCents: null,
    legalDetail: null,
    organizationId: "org",
    unitId: 1,
    connectionId: "c",
    provider: "sw_sapien",
    channel: "cfdi",
    environment: "sandbox",
    billingDocumentId: 1,
    creditNoteId: null,
    paymentReceiptId: null,
    documentNumber: "FAC-1",
    format: "cfdi-4.0",
    processingRule: null,
    recipientScheme: null,
    recipientIdentifier: null,
    status: "CLEARED",
    payload: "",
    payloadSha256: "0".repeat(64),
    fileName: "FAC-1.xml",
    mimeType: "application/xml",
    providerReference: null,
    providerStatus: null,
    providerStatusCode: null,
    responseReason: null,
    attempts: 1,
    nextAttemptAt: null,
    lastAttemptAt: null,
    nextPollAt: null,
    lastErrorCode: null,
    lastErrorProviderCode: null,
    lastErrorMessage: null,
    submittedAt: now,
    deliveredAt: null,
    respondedAt: null,
    paidAt: null,
    failedAt: null,
    sendOptions: null,
    clearanceNumber: null,
    clearanceAt: null,
    clearanceReceipt: null,
    verificationUrl: null,
    cancelReason: null,
    cancelReplacement: null,
    cancelRequestedAt: null,
    cancelledAt: null,
    cancelReceipt: null,
    requestedBy: "u",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

const STAMPED = `<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" FormaPago="99" NoCertificado="30001000000500003416" MetodoPago="PPD" TipoDeComprobante="I" Exportacion="01" LugarExpedicion="42501" Sello="SELLO">
  <cfdi:Emisor Rfc="EKU9003173C9" Nombre="ESCUELA KEMPER URGATE" RegimenFiscal="601"/>
  <cfdi:Receptor Rfc="URE180429TM6" Nombre="UNIVERSIDAD ROBOTICA ESPAÑOLA" DomicilioFiscalReceptor="86991" RegimenFiscalReceptor="601" UsoCFDI="G03"/>
  <cfdi:Complemento><tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="1.1" UUID="E710E588-269D-421E-81C3-2B77F58C31AA" FechaTimbrado="2026-12-14T10:14:30" RfcProvCertif="SPR190613I52" SelloCFD="SELLO" NoCertificadoSAT="30001000000500003456" SelloSAT="SAT"/></cfdi:Complemento>
</cfdi:Comprobante>`;

describe("clearance block on the billing PDF", () => {
  it("prints the CFDI fields the representación impresa needs, with the TFD chain", () => {
    const print = clearancePrintOf(
      row({
        clearanceNumber: "E710E588-269D-421E-81C3-2B77F58C31AA",
        clearanceReceipt: STAMPED,
        verificationUrl:
          "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=E710",
      }),
    );
    const values = Object.fromEntries(
      (print?.rows ?? []).map((entry) => [entry.label, entry.value]),
    );
    expect(values["Folio fiscal (UUID)"]).toBe(
      "E710E588-269D-421E-81C3-2B77F58C31AA",
    );
    expect(values["Método de pago"]).toBe(
      "PPD - Pago en parcialidades o diferido",
    );
    expect(values["Uso del CFDI"]).toBe("G03 - Gastos en general");
    expect(values["Régimen fiscal del emisor"]).toBe(
      "601 - General de Ley Personas Morales",
    );
    expect(
      values[
        "Cadena original del complemento de certificación digital del SAT"
      ],
    ).toBe(
      "||1.1|E710E588-269D-421E-81C3-2B77F58C31AA|2026-12-14T10:14:30|SPR190613I52|SELLO|30001000000500003456||",
    );
    expect(print?.legend).toBe(
      "Este documento es una representación impresa de un CFDI",
    );
  });

  it("prints the KSeF QR with the KSeF number, or OFFLINE while the number is pending", () => {
    const pending = clearancePrintOf(
      row({
        channel: "ksef",
        provider: "ksef",
        status: "SUBMITTED",
        verificationUrl:
          "https://qr-demo.ksef.mf.gov.pl/invoice/2234567895/14-12-2026/abc",
      }),
    );
    expect(pending?.qrLabel).toBe("OFFLINE");
    const cleared = clearancePrintOf(
      row({
        channel: "ksef",
        provider: "ksef",
        clearanceNumber: "2234567895-20261214-0100001AF629-AF",
        verificationUrl:
          "https://qr-demo.ksef.mf.gov.pl/invoice/2234567895/14-12-2026/abc",
      }),
    );
    expect(cleared?.qrLabel).toBe("2234567895-20261214-0100001AF629-AF");
  });
});
