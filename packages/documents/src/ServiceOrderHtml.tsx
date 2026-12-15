/** @jsxImportSource react */
import type { PaperSize } from "@calibra-facil/shared/paper-size";
import {
  DEFAULT_DOCUMENT_LANGUAGE,
  type DocumentLanguage,
} from "@calibra-facil/shared/document-language";
import { formatInstant, formatMoney } from "@calibra-facil/shared/format";
import {
  approvedQuoteCents,
  quoteItemDecision,
  quoteTotals,
  type QuoteItemDecision,
} from "@calibra-facil/shared/quote-optionals";
import type { ReactNode } from "react";
import { serviceOrderDocumentMessages } from "./service-order/messages/index.js";
import type {
  IntakeType,
  RequestedService,
  ServiceOrderDocumentMessages,
} from "./service-order/messages/types.js";

type ServiceOrderDocumentItem = {
  description: string;
  quantity: number;
  unit: string;
  unitPriceCents: number;
  totalPriceCents: number;
  type?: string;
};

type DocumentPrintedIdentifier = {
  label: string;
  display: string;
};

export type ServiceOrderDocumentData = {
  serviceOrderNumber: string;
  paper?: PaperSize;
  currency?: string | null;
  openedAt: Date | string;
  timeZone?: string;
  lab: {
    name: string;
    cnpj?: string | null;
    identifiers?: DocumentPrintedIdentifier[] | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    logoUrl?: string | null;
    authorizationNumber?: string | null;
  };
  unit?: { name: string | null };
  customer: {
    name: string;
    taxId?: string | null;
    taxIdLabel?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
  };
  asset: {
    name: string;
    type?: string | null;
    manufacturer?: string | null;
    model?: string | null;
    serialNumber?: string | null;
    patrimonyNumber?: string | null;
    tag?: string | null;
    observedIdentification?: string | null;
    specs?: Array<{ label: string; value: string }>;
    metrologyRegime?: "INDUSTRIAL" | "LEGAL" | "UNKNOWN";
  };
  intake: {
    claimedDefect: string;
    intakeCondition: string;
    accessories?: string | null;
    invoiceRemittanceNumber?: string | null;
    invoiceRemittanceKey?: string | null;
    carrierName?: string | null;
    thirdPartyName?: string | null;
    removedSealingMarkNumber?: string | null;
    affixedSealingMarkNumber?: string | null;
    inmetroRepairMarkNumber?: string | null;
    clientVisibleNotes?: string | null;
    internalNotes?: string | null;
    terms?: string | null;
  };
  requestedServices?: RequestedService[];
  intakeType?: string | null;
  isExternalService?: boolean;
  serviceStartedAt?: Date | string | null;
  previousServiceOrderNumber?: string | null;
  previousTechnicianName?: string | null;
  qrCodeDataUrl?: string | null;
  publicUrl?: string | null;
  receiverName?: string | null;
  signatureDataUrl?: string | null;
};

export type ServiceOrderTagData = {
  serviceOrderNumber: string;
  customerName: string;
  assetName: string;
  serialNumber?: string | null;
  patrimonyNumber?: string | null;
  openedAt: Date | string;
  qrCodeDataUrl?: string | null;
  timeZone?: string;
};

type ServiceOrderQuoteDocumentItem = ServiceOrderDocumentItem & {
  id?: number;
  code?: string | null;
  optional?: boolean;
};

export type ServiceOrderQuoteData = ServiceOrderDocumentData & {
  quote: {
    quoteNumber: string;
    version: number;
    status?: string;
    approvedOptionalItemIds?: number[];
    validUntil?: Date | string | null;
    paymentTerms?: string | null;
    deliveryEstimate?: string | null;
    warrantyTerms?: string | null;
    diagnosis?: string | null;
    clientMessage?: string | null;
    items: ServiceOrderQuoteDocumentItem[];
    subtotalServicesCents: number;
    subtotalPartsCents: number;
    discountCents: number;
    freightCents: number;
    totalCents: number;
  };
};

type ServiceOrderSignatureBlock = {
  signerName: string;
  signedAt?: Date | string | null;
  dataUrl?: string | null;
};

export type ServiceOrderDeliveryReceiptData = ServiceOrderDocumentData & {
  delivery: {
    documentNumber: string;
    version: number;
    issuedAt?: Date | string | null;
    deliveredAt?: Date | string | null;
    deliveredToName?: string | null;
    deliveredToDocument?: string | null;
    deliveryMethod?: string | null;
    deliveryNotes?: string | null;
    inmetroRepairMarkNumber?: string | null;
    inmetroRepairMarkIssuedAt?: Date | string | null;
    technicianSignature?: ServiceOrderSignatureBlock | null;
    clientSignature?: ServiceOrderSignatureBlock | null;
  };
  execution: {
    servicePerformed?: string | null;
    partsUsedSummary?: string | null;
    technicalNotes?: string | null;
    result?: string | null;
    finishedAt?: Date | string | null;
    items: ServiceOrderDocumentItem[];
    subtotalServicesCents: number;
    subtotalPartsCents: number;
    totalCents: number;
  };
};

function pageStylesFor(paper: PaperSize | null | undefined): string {
  return paper === "Letter"
    ? pageStyles.replace("size: A4;", "size: letter;")
    : pageStyles;
}

const pageStyles = `
  @page { size: A4; margin: 6mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; font-family: Arial, Helvetica, sans-serif; font-size: 8pt; line-height: 1.1; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  .copy-tag { margin-bottom: 0.45mm; font-size: 7.2pt; font-weight: 700; text-transform: uppercase; }
  .header { width: 100%; border-collapse: collapse; margin-bottom: 0.7mm; }
  .header td { border: 1px solid #000; padding: 0.75mm 1mm; vertical-align: top; }
  .title { margin: 0; font-size: 11pt; line-height: 1; font-weight: 700; }
  .meta-title { font-size: 6.2pt; font-weight: 700; text-transform: uppercase; margin-bottom: 0.25mm; }
  .os-number { font-size: 10.5pt; font-weight: 700; font-family: "Courier New", monospace; margin-bottom: 0.25mm; }
  .meta-line { margin: 0; font-size: 6.9pt; }
  .header-info { margin-top: 0.35mm; font-size: 6.8pt; line-height: 1.08; }
  .header-info-line { margin: 0.05mm 0; }
  .header-brand { display: flex; align-items: center; gap: 2mm; }
  .lab-logo { max-height: 13mm; max-width: 42mm; object-fit: contain; flex: 0 0 auto; }
  .lab-copy .lab-logo { max-height: 10mm; max-width: 34mm; }
  .section-title { margin: 0.7mm 0 0.35mm; padding: 0.35mm 0.7mm; border: 1px solid #000; font-size: 7.1pt; font-weight: 700; text-transform: uppercase; background: #f2f2f2; }
  table.form-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 0.7mm; }
  .form-table td, .form-table th { border: 1px solid #000; padding: 0.55mm 0.85mm; vertical-align: top; }
  .form-table th { text-align: left; font-size: 6.8pt; font-weight: 700; text-transform: uppercase; background: #f2f2f2; }
  .cell-label { display: block; font-size: 6.1pt; font-weight: 700; text-transform: uppercase; margin-bottom: 0.15mm; }
  .cell-value { display: block; min-height: 1.8mm; white-space: pre-wrap; overflow-wrap: anywhere; }
  .cell-value-tall { min-height: 6.5mm; }
  /* Handwriting slot: same rule everywhere a field is completed by pen, so blank
     fields read as "fill me" while absent data reads as an em dash. */
  .fill-line { display: inline-block; min-width: 20mm; height: 2.7mm; border-bottom: 0.25mm solid #000; }
  .mono-id { font-family: "Courier New", monospace; font-variant-numeric: tabular-nums; }
  .notes-box { border: 1px solid #000; min-height: 6mm; padding: 0.65mm 0.85mm; white-space: pre-wrap; margin-bottom: 0.55mm; }
  .writing-box { border: 1px solid #000; height: 12mm; padding: 0; margin-bottom: 0.6mm; background: repeating-linear-gradient(to bottom, #fff 0, #fff 4.6mm, #000 4.6mm, #000 4.72mm); }
  .writing-box.compact { height: 7mm; }
  .writing-box.observations { height: 9mm; }
  .parts-table td { height: 4.2mm; }
  .signature-table td { height: 5.5mm; }
  .fine-print { font-size: 7.5pt; }
  .compact-list { margin: 0; padding-left: 3.5mm; }
  .compact-list li { margin: 0.65mm 0; }
  .checkbox-line { display: inline-block; margin-right: 1.8mm; white-space: nowrap; }
  .checkbox { display: inline-block; width: 2.35mm; height: 2.35mm; border: 1px solid #000; margin-right: 0.55mm; vertical-align: -0.45mm; text-align: center; font-size: 5pt; font-weight: 700; line-height: 2.2mm; overflow: hidden; }
  /* The lab via carries every working field plus roomy ruled handwriting areas. With the
     intake-method/address/service-start fields it runs slightly past one A4, so scale the via
     down uniformly to fit while filling the page (matches the approved preview proportions). */
  .lab-copy { font-size: 7.45pt; zoom: 0.9; }
  .lab-copy .header td { padding: 0.55mm 0.8mm; }
  .lab-copy .title { font-size: 10.2pt; }
  .lab-copy .os-number { font-size: 9.6pt; }
  .lab-copy .section-title { margin-top: 0.45mm; }
  .lab-copy table.form-table { margin-bottom: 0.45mm; }
  .lab-copy .form-table td, .lab-copy .form-table th { padding: 0.45mm 0.7mm; }
  .lab-copy .cell-label { font-size: 5.8pt; }
  .lab-copy .cell-value { min-height: 1.45mm; }
  .lab-copy .cell-value-tall { min-height: 6.5mm; }
  .lab-copy .notes-box { min-height: 5mm; }
  /* Lab-copy handwriting areas: 6mm rule spacing × 4 lines = 24mm. */
  .lab-copy .writing-box { height: 18mm; background: repeating-linear-gradient(to bottom, #fff 0, #fff 6mm, #000 6mm, #000 6.12mm); }
  .lab-copy .writing-box.compact { height: 24mm; }
  .lab-copy .writing-box.observations { height: 18mm; }
  .lab-copy .parts-table td { height: 7mm; }
  .lab-copy .signature-table td { height: 4mm; }
  .qr { width: 82px; height: 82px; object-fit: contain; }
  /* Brand block centers in the header cell instead of floating at the top of the
     taller QR column; the QR sits BESIDE the OS metadata (not stacked under it), so
     the header no longer dictates ~14mm of dead space — that spill was what pushed
     the lab via past one A4 on instruments with a full spec blueprint. */
  .header .header-brand-cell { vertical-align: middle; }
  .header-meta { display: flex; justify-content: space-between; align-items: flex-start; gap: 1.6mm; }
  .qr-cell { flex: 0 0 auto; text-align: center; }
  .qr-url { font-size: 5.4pt; line-height: 1.15; overflow-wrap: anywhere; margin-top: 0.5mm; }
  .field { margin: 2px 0; }
  .label { font-weight: 700; }
  table.quote-table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  .quote-table th, .quote-table td { border-bottom: 1px solid #e5e7eb; padding: 5px; text-align: left; }
  .quote-table th { background: #f3f4f6; font-weight: 700; }
  .num { text-align: right; }
  .total { font-size: 15px; font-weight: 700; }
  .item-code { color: #6b7280; font-size: 8pt; }
  .optional-tag { color: #6b7280; font-style: italic; }
  .optional-note { color: #6b7280; font-size: 8pt; margin-top: 2px; }
  tr.left-out td { color: #9ca3af; }
  tr.left-out .line-total { text-decoration: line-through; }
  .tag { width: 90mm; min-height: 42mm; border: 1px solid #111827; padding: 6mm; display: grid; grid-template-columns: 1fr 24mm; gap: 5mm; }
  .tag-title { font-size: 18px; font-weight: 700; }
  .tag .qr { width: 24mm; height: 24mm; }
  .receipt-page { font-size: 8.2pt; }
  .receipt-page .section-title { margin-top: 1mm; }
  .receipt-total { font-size: 11pt; font-weight: 700; }
  .seal-box { border: 1px dashed #000; min-height: 26mm; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 7pt; font-weight: 700; text-transform: uppercase; }
  .signature-img { display: block; max-width: 60mm; max-height: 12mm; object-fit: contain; margin: 0 auto 1mm; }
  .signature-line { border-top: 1px solid #000; padding-top: 1mm; text-align: center; min-height: 8mm; }
  /* Delivery receipt: flex header (avoids the whitespace of an equal-height
     table) + flex-column page so the open signature lines anchor to the sheet
     foot and the body fills it; degrades gracefully when the items table grows. */
  .receipt-page { font-size: 8.2pt; display: flex; flex-direction: column; min-height: 270mm; }
  .receipt-page .section-title { margin-top: 0.7mm; }
  .receipt-page .form-table td, .receipt-page .form-table th { padding: 0.42mm 0.72mm; }
  .receipt-head { display: flex; align-items: stretch; gap: 2.6mm; border: 1px solid #000; padding: 1.2mm 2.2mm; margin-bottom: 1mm; }
  .receipt-brand { display: flex; align-items: center; gap: 2.6mm; flex: 1 1 auto; }
  .receipt-head .lab-logo { max-height: 12.5mm; max-width: 40mm; object-fit: contain; }
  .receipt-brand-text { display: flex; flex-direction: column; justify-content: center; gap: 0.3mm; }
  .receipt-lab-name { font-size: 10pt; font-weight: 700; line-height: 1.05; }
  .receipt-lab-line { font-size: 6.9pt; line-height: 1.18; }
  .receipt-meta { flex: 0 0 49mm; border-left: 1px solid #000; padding-left: 2.4mm; display: flex; flex-direction: column; justify-content: center; gap: 0.2mm; }
  .receipt-doc-title { font-size: 8.4pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
  .receipt-doc-sub { font-size: 5.6pt; line-height: 1.1; color: #333; margin: 0.2mm 0 0.3mm; }
  .receipt-meta .os-number { font-size: 11pt; margin: 0; }
  .receipt-meta-row { font-size: 6.7pt; line-height: 1.15; }
  .receipt-qr-wrap { display: flex; align-items: center; gap: 1.8mm; margin-top: 0.7mm; }
  /* 46px (~12mm) put the QR modules under the ~0.4mm reliable laser-print floor for
     a 60+ char URL; 64px (~17mm) keeps error-margin for the portal link. */
  .receipt-qr-wrap .qr { width: 64px; height: 64px; flex: 0 0 auto; }
  .receipt-qr-cap { font-size: 5.9pt; line-height: 1.18; max-width: 29mm; }
  .exec-notes { min-height: 12mm; }
  .exec-note + .exec-note { margin-top: 1mm; }
  .num, .receipt-total, .os-number { font-variant-numeric: tabular-nums; }
  .total-strong { background: #f2f2f2; border: 1.4pt solid #000 !important; text-align: right; }
  .total-strong .receipt-total { font-size: 12pt; }
  /* Marca de Reparo paste target: crop-mark corners (not a full box) sized to the
     ~40x7mm label + ~1mm tolerance, so it's an unmistakable placement target and
     not an oversized field people write inside. */
  .seal-cell { text-align: center; vertical-align: middle; width: 50mm; }
  .seal-cap { font-size: 6.4pt; font-weight: 700; line-height: 1.1; }
  .seal-target { position: relative; width: 42mm; height: 8mm; margin: 0.8mm auto; }
  .seal-cm { position: absolute; width: 2.3mm; height: 2.3mm; }
  .seal-cm-tl { top: 0; left: 0; border-top: 0.3mm solid #000; border-left: 0.3mm solid #000; }
  .seal-cm-tr { top: 0; right: 0; border-top: 0.3mm solid #000; border-right: 0.3mm solid #000; }
  .seal-cm-bl { bottom: 0; left: 0; border-bottom: 0.3mm solid #000; border-left: 0.3mm solid #000; }
  .seal-cm-br { bottom: 0; right: 0; border-bottom: 0.3mm solid #000; border-right: 0.3mm solid #000; }
  .seal-dim { font-size: 6pt; color: #555; }
  .seal-note { display: block; font-size: 6.4pt; font-weight: 400; text-transform: none; margin-top: 0.9mm; }
  .seal-section { break-inside: avoid; }
  .ack-line { border: 1px solid #000; padding: 0.8mm 1.2mm; font-size: 7pt; line-height: 1.22; margin: 0.5mm 0; }
  .sign-area { margin-top: auto; display: flex; gap: 18mm; padding-top: 3.5mm; break-inside: avoid; }
  .sign-slot { flex: 1 1 0; min-width: 0; }
  .sign-caption { font-size: 6.7pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.3px; margin-bottom: 1mm; text-align: center; }
  .sign-space { height: 10mm; }
  .sign-img { display: block; max-height: 10mm; max-width: 68mm; object-fit: contain; margin: 0 auto; }
  .sign-rule { width: 100%; border-top: 1px solid #000; }
  .sign-name { font-size: 8.6pt; font-weight: 700; margin-top: 1.2mm; text-align: center; }
  .sign-role { font-size: 7.2pt; line-height: 1.22; text-align: center; }
  .sign-sub { font-size: 6.8pt; text-align: center; }
  .sign-id { margin-top: 3mm; }
  .sign-field { display: flex; align-items: flex-end; gap: 1.6mm; margin-top: 3mm; }
  .sign-field-label { font-size: 7pt; white-space: nowrap; }
  .sign-blank { flex: 1 1 auto; border-bottom: 1px solid #000; height: 3.2mm; }
  .sign-date { display: flex; align-items: flex-end; gap: 1.6mm; font-size: 8pt; margin-top: 3.2mm; letter-spacing: 0.3px; }
  .sign-date-cells { white-space: nowrap; }
`;

function money(cents: number, currency?: string | null) {
  return formatMoney(cents, currency ?? undefined);
}

function text(value: unknown, fallback = "—") {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
}

function isIntakeType(
  value: string,
  labels: Record<IntakeType, string>,
): value is IntakeType {
  return Object.hasOwn(labels, value);
}

function intakeTypeLabel(
  m: ServiceOrderDocumentMessages,
  value?: string | null,
) {
  if (!value) return "—";
  return isIntakeType(value, m.intake.intakeTypes)
    ? m.intake.intakeTypes[value]
    : value;
}

function requestedServiceLabels(
  m: ServiceOrderDocumentMessages,
  services: readonly RequestedService[] | undefined,
) {
  return (services ?? ["quote"]).map(
    (service) => m.common.requestedServices[service],
  );
}

function Field({
  m,
  label,
  value,
}: {
  m: ServiceOrderDocumentMessages;
  label: string;
  value?: unknown;
}) {
  return (
    <div className="field">
      <span className="label">
        {label}
        {m.colon}
      </span>
      <span>{value ? String(value) : "—"}</span>
    </div>
  );
}

function Cell({
  label,
  value,
  fallback,
  tall,
  mono,
  fillIn,
  colSpan,
}: {
  label: string;
  value?: unknown;
  fallback?: string;
  tall?: boolean;
  mono?: boolean;
  fillIn?: boolean;
  colSpan?: number;
}) {
  const valueClass = [
    "cell-value",
    tall ? "cell-value-tall" : null,
    mono ? "mono-id" : null,
  ]
    .filter(Boolean)
    .join(" ");
  const isEmpty = value === null || value === undefined || value === "";
  return (
    <td colSpan={colSpan}>
      <span className="cell-label">{label}</span>
      <span className={valueClass}>
        {fillIn && isEmpty ? (
          <span className="fill-line" />
        ) : (
          text(value, fallback)
        )}
      </span>
    </td>
  );
}

function AssetSpecRows({
  specs,
}: {
  specs?: Array<{ label: string; value: string }>;
}) {
  if (!specs || specs.length === 0) return null;
  const rows: Array<Array<{ label: string; value: string }>> = [];
  for (let i = 0; i < specs.length; i += 3) rows.push(specs.slice(i, i + 3));
  return (
    <>
      {rows.map((cells) => (
        <tr key={cells.map((c) => c.label).join("|")}>
          {cells.map((spec) => (
            <Cell key={spec.label} label={spec.label} value={spec.value} />
          ))}
        </tr>
      ))}
    </>
  );
}

function CheckboxLine({
  label,
  checked,
}: {
  label: ReactNode;
  checked?: boolean;
}) {
  return (
    <span className="checkbox-line">
      <span className="checkbox">{checked ? "X" : ""}</span>
      {label}
    </span>
  );
}

function formatPublicUrlHost(publicUrl?: string | null) {
  if (!publicUrl) return null;
  const match = publicUrl.match(/^https?:\/\/([^/]+)/);
  return match ? match[1] : publicUrl;
}

function Header({
  data,
  m,
}: {
  data: ServiceOrderDocumentData;
  m: ServiceOrderDocumentMessages;
}) {
  return (
    <table className="header">
      <tbody>
        <tr>
          <td className="header-brand-cell" style={{ width: "64%" }}>
            <div className="header-brand">
              {data.lab.logoUrl ? (
                <img
                  className="lab-logo"
                  src={data.lab.logoUrl}
                  alt={data.lab.name}
                />
              ) : null}
              <div>
                <h1 className="title">{m.intake.title}</h1>
                <div className="header-info">
                  <div className="header-info-line">{data.lab.name}</div>
                  <div className="header-info-line">
                    {[data.lab.phone, data.lab.email]
                      .filter(Boolean)
                      .join(" | ") || "—"}
                  </div>
                  {data.lab.identifiers ? (
                    data.lab.identifiers.map((identifier) => (
                      <div
                        className="header-info-line"
                        key={`${identifier.label}-${identifier.display}`}
                      >
                        {identifier.label}
                        {m.colon}
                        {identifier.display}
                      </div>
                    ))
                  ) : (
                    <div className="header-info-line">
                      {`CNPJ${m.colon}`}
                      {text(data.lab.cnpj)}
                    </div>
                  )}
                  <div className="header-info-line">
                    {text(data.lab.address)}
                  </div>
                </div>
              </div>
            </div>
          </td>
          <td style={{ width: "36%" }}>
            <div className="header-meta">
              <div>
                <div className="meta-title">{m.common.serviceOrderNumber}</div>
                <div className="os-number">{data.serviceOrderNumber}</div>
                <div className="meta-line">
                  {m.intake.openedAtPrefix}{" "}
                  {formatInstant(data.openedAt, "date-time", {
                    timeZone: data.timeZone,
                  })}
                </div>
                <div className="meta-line">
                  {m.intake.receivedAtPrefix}{" "}
                  {formatInstant(data.openedAt, "date-time", {
                    timeZone: data.timeZone,
                  })}
                </div>
                <div className="meta-line">
                  {m.intake.estimatePrefix}
                  <span className="fill-line" />
                </div>
              </div>
              {data.qrCodeDataUrl ? (
                <div className="qr-cell">
                  <img className="qr" src={data.qrCodeDataUrl} alt="QR Code" />
                  <div className="qr-url">
                    {formatPublicUrlHost(data.publicUrl)}
                  </div>
                </div>
              ) : null}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function ReceiptHeader({
  data,
  m,
}: {
  data: ServiceOrderDeliveryReceiptData;
  m: ServiceOrderDocumentMessages;
}) {
  const legalMetrology = data.asset.metrologyRegime === "LEGAL";
  const identityLines = data.lab.identifiers
    ? data.lab.identifiers.map(
        (identifier) => `${identifier.label} ${identifier.display}`,
      )
    : [`CNPJ ${text(data.lab.cnpj)}`];
  const cnpjLine = [
    ...identityLines,
    data.lab.authorizationNumber
      ? m.receipt.authorization(data.lab.authorizationNumber)
      : null,
  ]
    .filter(Boolean)
    .join("  ·  ");
  return (
    <div className="receipt-head">
      <div className="receipt-brand">
        {data.lab.logoUrl ? (
          <img
            className="lab-logo"
            src={data.lab.logoUrl}
            alt={data.lab.name}
          />
        ) : null}
        <div className="receipt-brand-text">
          <div className="receipt-lab-name">{data.lab.name}</div>
          <div className="receipt-lab-line">
            {[data.lab.phone, data.lab.email].filter(Boolean).join("  ·  ") ||
              "—"}
          </div>
          <div className="receipt-lab-line">{cnpjLine}</div>
          <div className="receipt-lab-line">{text(data.lab.address)}</div>
        </div>
      </div>
      <div className="receipt-meta">
        <div className="receipt-doc-title">{m.receipt.title}</div>
        {legalMetrology ? (
          <div className="receipt-doc-sub">
            {m.receipt.legalMetrologyNotice}
          </div>
        ) : null}
        <div className="os-number">{data.serviceOrderNumber}</div>
        <div className="receipt-meta-row">
          {m.receipt.documentPrefix}{" "}
          <span className="mono-id">{data.delivery.documentNumber}</span>
          {m.receipt.versionPrefix}
          {data.delivery.version}
        </div>
        <div className="receipt-meta-row">
          {m.receipt.issuedAtPrefix}{" "}
          {formatInstant(data.delivery.issuedAt, "date-time", {
            timeZone: data.timeZone,
          })}
        </div>
        <div className="receipt-meta-row">
          {m.receipt.deliveredAtPrefix}{" "}
          {formatInstant(data.delivery.deliveredAt, "date-time", {
            timeZone: data.timeZone,
          })}
        </div>
        {data.qrCodeDataUrl ? (
          <div className="receipt-qr-wrap">
            <img className="qr" src={data.qrCodeDataUrl} alt="QR Code" />
            <div className="receipt-qr-cap">{m.receipt.qrCaption}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SignatureSlot({
  m,
  caption,
  role,
  sub,
  idFields,
  signature,
}: {
  m: ServiceOrderDocumentMessages;
  caption: string;
  role: string;
  sub?: string | null;
  idFields?: readonly string[];
  signature?: ServiceOrderSignatureBlock | null;
}) {
  return (
    <div className="sign-slot">
      <div className="sign-caption">{caption}</div>
      {signature?.dataUrl ? (
        <img className="sign-img" src={signature.dataUrl} alt={caption} />
      ) : (
        <div className="sign-space" />
      )}
      <div className="sign-rule" />
      <div className="sign-name">{text(signature?.signerName, "")}</div>
      <div className="sign-role">{role}</div>
      {sub ? <div className="sign-sub">{sub}</div> : null}
      {idFields && idFields.length > 0 ? (
        <div className="sign-id">
          {idFields.map((label) => (
            <div className="sign-field" key={label}>
              <span className="sign-field-label">{label}</span>
              <span className="sign-blank" />
            </div>
          ))}
        </div>
      ) : null}
      <div className="sign-date">
        <span className="sign-field-label">{m.receipt.date}</span>
        <span className="sign-date-cells">____ / ____ / ________</span>
      </div>
    </div>
  );
}

function DeliveryReceiptCopy({
  data,
  m,
  copy,
}: {
  data: ServiceOrderDeliveryReceiptData;
  m: ServiceOrderDocumentMessages;
  copy: "client" | "lab";
}) {
  const sealNumber =
    data.delivery.inmetroRepairMarkNumber ??
    data.intake.inmetroRepairMarkNumber;
  const receivedBy =
    [data.delivery.deliveredToName, data.delivery.deliveredToDocument]
      .filter(Boolean)
      .join("  ·  ") || null;
  const requestedService =
    requestedServiceLabels(m, data.requestedServices ?? []).join(", ") || null;
  const serviceLocation = data.isExternalService
    ? (data.customer.address ?? m.receipt.atCustomer)
    : m.receipt.atLaboratory;
  return (
    <section className="page receipt-page">
      <div className="copy-tag">
        {copy === "client" ? m.common.clientCopy : m.common.labCopy}
      </div>
      <ReceiptHeader data={data} m={m} />

      <div className="section-title">{m.common.customer}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell label={m.receipt.customerName} value={data.customer.name} />
            <Cell
              label={data.customer.taxIdLabel ?? m.receipt.customerTaxId}
              value={data.customer.taxId}
            />
          </tr>
          <tr>
            <Cell label={m.common.phone} value={data.customer.phone} />
            <Cell label={m.common.email} value={data.customer.email} />
          </tr>
          <tr>
            <td colSpan={2}>
              <span className="cell-label">{m.receipt.address}</span>
              <span className="cell-value">{text(data.customer.address)}</span>
            </td>
          </tr>
        </tbody>
      </table>

      <div className="section-title">{m.common.equipment}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell label={m.common.equipment} value={data.asset.name} />
            <Cell
              label={m.common.manufacturer}
              value={data.asset.manufacturer}
            />
            <Cell label={m.common.model} value={data.asset.model} />
          </tr>
          <tr>
            <Cell
              label={m.common.serialNumber}
              value={data.asset.serialNumber}
            />
            <Cell
              label={m.receipt.assetNumber}
              value={data.asset.patrimonyNumber}
            />
            <Cell label={m.receipt.tag} value={data.asset.tag} />
          </tr>
          <AssetSpecRows specs={data.asset.specs} />
          {data.asset.observedIdentification ? (
            <tr>
              <td colSpan={3}>
                <span className="cell-label">
                  {m.receipt.observedIdentification}
                </span>
                <span className="cell-value">
                  {data.asset.observedIdentification}
                </span>
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>

      <div className="section-title">{m.common.servicePerformed}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell label={m.common.requestedService} value={requestedService} />
            <Cell label={m.common.result} value={data.execution.result} />
            <Cell
              label={m.receipt.deliveryMethod}
              value={data.delivery.deliveryMethod}
            />
          </tr>
          <tr>
            <Cell label={m.receipt.serviceLocation} value={serviceLocation} />
            <Cell
              label={m.receipt.finishedAt}
              value={formatInstant(data.execution.finishedAt, "date-time", {
                timeZone: data.timeZone,
              })}
            />
            <Cell
              label={m.receipt.deliveredAt}
              value={formatInstant(data.delivery.deliveredAt, "date-time", {
                timeZone: data.timeZone,
              })}
            />
          </tr>
          <tr>
            <td colSpan={3}>
              <span className="cell-label">{m.receipt.receivedBy}</span>
              <span className="cell-value">{text(receivedBy)}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div className="notes-box exec-notes">
        {[
          {
            label: m.common.servicePerformed,
            value: data.execution.servicePerformed,
          },
          { label: m.common.partsUsed, value: data.execution.partsUsedSummary },
          {
            label: m.receipt.technicalNotes,
            value: data.execution.technicalNotes,
          },
        ]
          .filter((block) => block.value)
          .map((block) => (
            <div key={block.label} className="exec-note">
              <span className="cell-label">{block.label}</span>
              <span className="cell-value">{block.value}</span>
            </div>
          ))}
      </div>

      <div className="section-title">{m.receipt.chargedItems}</div>
      <table className="form-table parts-table">
        <thead>
          <tr>
            <th style={{ width: "46%" }}>{m.common.description}</th>
            <th style={{ width: "10%" }}>{m.common.quantity}</th>
            <th style={{ width: "10%" }}>{m.common.unit}</th>
            <th style={{ width: "17%" }}>{m.common.unitValue}</th>
            <th style={{ width: "17%" }}>{m.common.totalValue}</th>
          </tr>
        </thead>
        <tbody>
          {data.execution.items.map((item, index) => (
            <tr key={index}>
              <td>{item.description}</td>
              <td className="num">{m.formatQuantity(item.quantity)}</td>
              <td>{item.unit}</td>
              <td className="num">
                {money(item.unitPriceCents, data.currency)}
              </td>
              <td className="num">
                {money(item.totalPriceCents, data.currency)}
              </td>
            </tr>
          ))}
          {data.execution.items.length === 0 ? (
            <tr>
              <td colSpan={5}>{m.receipt.noItems}</td>
            </tr>
          ) : null}
        </tbody>
      </table>

      <table className="form-table">
        <tbody>
          <tr>
            <Cell
              label={m.common.services}
              value={money(data.execution.subtotalServicesCents, data.currency)}
            />
            <Cell
              label={m.common.parts}
              value={money(data.execution.subtotalPartsCents, data.currency)}
            />
            <td className="total-strong">
              <span className="cell-label">{m.receipt.repairTotal}</span>
              <span className="cell-value receipt-total">
                {money(data.execution.totalCents, data.currency)}
              </span>
            </td>
          </tr>
        </tbody>
      </table>

      {data.asset.metrologyRegime === "LEGAL" ? (
        <>
          <div className="section-title">{m.receipt.marksSection}</div>
          <table className="form-table seal-section">
            <tbody>
              <tr>
                <Cell
                  label={m.common.repairMarkNumber}
                  value={sealNumber}
                  mono
                />
                <Cell
                  label={m.receipt.issuedAt}
                  value={formatInstant(
                    data.delivery.inmetroRepairMarkIssuedAt,
                    "date-time",
                    { timeZone: data.timeZone },
                  )}
                />
                <td className="seal-cell" rowSpan={3}>
                  {copy === "lab" ? (
                    <>
                      <div className="seal-cap">
                        {m.receipt.pasteRepairMark}
                      </div>
                      <div className="seal-target">
                        <span className="seal-cm seal-cm-tl" />
                        <span className="seal-cm seal-cm-tr" />
                        <span className="seal-cm seal-cm-bl" />
                        <span className="seal-cm seal-cm-br" />
                      </div>
                    </>
                  ) : (
                    <span className="seal-note">
                      {m.receipt.repairMarkVerification}
                    </span>
                  )}
                </td>
              </tr>
              <tr>
                <Cell
                  label={m.common.removedSealNumber}
                  value={data.intake.removedSealingMarkNumber}
                  mono
                />
                <Cell
                  label={m.common.affixedSealNumber}
                  value={data.intake.affixedSealingMarkNumber}
                  mono
                />
              </tr>
              <tr>
                <td colSpan={2}>
                  <span className="cell-label">{m.receipt.deliveryNotes}</span>
                  <span className="cell-value">
                    {text(data.delivery.deliveryNotes)}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </>
      ) : (
        <>
          <div className="section-title">{m.receipt.conclusion}</div>
          <table className="form-table">
            <tbody>
              <tr>
                <Cell
                  label={m.receipt.deliveryNotes}
                  value={data.delivery.deliveryNotes}
                />
                <Cell label={m.common.result} value={data.execution.result} />
              </tr>
            </tbody>
          </table>
        </>
      )}

      {copy === "client" ? (
        <div className="ack-line">{m.receipt.acknowledgement}</div>
      ) : null}

      <div className="sign-area">
        <SignatureSlot
          m={m}
          caption={m.receipt.technicianCaption}
          role={m.receipt.technicianRole}
          idFields={m.receipt.technicianIdFields}
          signature={data.delivery.technicianSignature}
        />
        <SignatureSlot
          m={m}
          caption={m.receipt.customerCaption}
          role={m.receipt.customerRole}
          sub={data.customer.name}
          idFields={m.receipt.customerIdFields}
          signature={data.delivery.clientSignature}
        />
      </div>
    </section>
  );
}

const EMPTY_PARTS_ROWS = [0, 1, 2, 3, 4, 5, 6];

function LabCopy({
  data,
  m,
}: {
  data: ServiceOrderDocumentData;
  m: ServiceOrderDocumentMessages;
}) {
  const assetTag = data.asset.patrimonyNumber ?? data.asset.tag;
  const requested = new Set(data.requestedServices ?? ["quote"]);
  const services = m.common.requestedServices;
  return (
    <section className="page lab-copy">
      <div className="copy-tag">{m.common.labCopy}</div>
      <Header data={data} m={m} />

      <div className="section-title">{m.intake.mainDetails}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell label={m.common.customer} value={data.customer.name} />
            <Cell
              label={data.customer.taxIdLabel ?? m.common.customerDocument}
              value={data.customer.taxId}
            />
            <Cell
              label={m.intake.evaluationStartedAt}
              value={
                data.serviceStartedAt
                  ? formatInstant(data.serviceStartedAt, "date-time", {
                      timeZone: data.timeZone,
                    })
                  : null
              }
              fillIn
            />
          </tr>
          <tr>
            <Cell
              label={m.intake.intakeMethod}
              value={intakeTypeLabel(m, data.intakeType)}
            />
            <Cell label={m.common.phone} value={data.customer.phone} />
            <Cell label={m.common.email} value={data.customer.email} />
          </tr>
          {data.isExternalService ? (
            <tr>
              <td colSpan={3}>
                <span className="cell-label">{m.intake.serviceAddress}</span>
                <span className="cell-value">
                  {text(data.customer.address)}
                </span>
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>

      <div className="section-title">{m.common.equipment}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell label={m.common.equipment} value={data.asset.name} />
            <Cell label={m.intake.assetTag} value={assetTag} />
            <Cell
              label={m.common.serialNumber}
              value={data.asset.serialNumber}
            />
          </tr>
          <tr>
            <Cell
              label={m.common.manufacturer}
              value={data.asset.manufacturer}
            />
            <Cell label={m.common.model} value={data.asset.model} />
            <Cell label={m.intake.assetType} value={data.asset.type} />
          </tr>
          <AssetSpecRows specs={data.asset.specs} />
        </tbody>
      </table>

      <div className="section-title">{m.intake.intakeSection}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell
              label={m.intake.visualCondition}
              value={data.intake.intakeCondition}
            />
            <Cell
              label={m.intake.accessories}
              value={data.intake.accessories}
            />
          </tr>
          <tr>
            {data.asset.metrologyRegime === "LEGAL" ? (
              <Cell
                label={m.common.removedSealNumber}
                value={data.intake.removedSealingMarkNumber}
                mono
              />
            ) : null}
            <Cell
              label={m.intake.remittanceDocument}
              value={
                data.intake.invoiceRemittanceNumber ??
                data.intake.invoiceRemittanceKey
              }
              mono
            />
          </tr>
          {data.asset.metrologyRegime === "LEGAL" ? (
            <tr>
              <Cell
                label={m.common.repairMarkNumber}
                value={data.intake.inmetroRepairMarkNumber}
                fallback=""
                mono
                tall
              />
              <Cell
                label={m.common.affixedSealNumber}
                value={data.intake.affixedSealingMarkNumber}
                fallback=""
                mono
                tall
              />
            </tr>
          ) : null}
        </tbody>
      </table>

      <div className="section-title">{m.intake.history}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell
              label={m.intake.previousServiceOrder}
              value={data.previousServiceOrderNumber}
            />
            <Cell
              label={m.intake.previousTechnician}
              value={data.previousTechnicianName}
              colSpan={2}
            />
          </tr>
        </tbody>
      </table>

      <div className="section">
        <div className="section-title">{m.common.requestedService}</div>
        <table className="form-table">
          <tbody>
            <tr>
              <td>
                <CheckboxLine
                  label={services.calibration}
                  checked={requested.has("calibration")}
                />
                <CheckboxLine
                  label={services.corrective_maintenance}
                  checked={requested.has("corrective_maintenance")}
                />
                <CheckboxLine
                  label={services.preventive_maintenance}
                  checked={requested.has("preventive_maintenance")}
                />
                <CheckboxLine
                  label={services.adjustment}
                  checked={requested.has("adjustment")}
                />
                <CheckboxLine
                  label={services.quote}
                  checked={requested.has("quote")}
                />
                <CheckboxLine
                  label={services.warranty}
                  checked={requested.has("warranty")}
                />
                <CheckboxLine
                  label={
                    <>
                      {m.intake.otherPrefix}
                      <span className="fill-line" />
                    </>
                  }
                  checked={requested.has("other")}
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="section-title">{m.intake.reportedProblem}</div>
      <div className="notes-box">{data.intake.claimedDefect}</div>

      <div className="section-title">{m.intake.diagnosis}</div>
      <div className="writing-box" />

      <div className="section-title">{m.common.servicePerformed}</div>
      <div className="writing-box compact" />

      <div className="section-title">{m.intake.observations}</div>
      <div className="writing-box observations" />

      <div className="section-title">{m.common.partsUsed}</div>
      <table className="form-table parts-table">
        <thead>
          <tr>
            <th style={{ width: "46%" }}>{m.common.description}</th>
            <th style={{ width: "12%" }}>{m.common.quantity}</th>
            <th style={{ width: "21%" }}>{m.common.unitValue}</th>
            <th style={{ width: "21%" }}>{m.common.totalValue}</th>
          </tr>
        </thead>
        <tbody>
          {EMPTY_PARTS_ROWS.map((row) => (
            <tr key={row}>
              <td />
              <td />
              <td />
              <td />
            </tr>
          ))}
        </tbody>
      </table>

      <div className="section-title">{m.intake.quoteAndApproval}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell label={m.intake.servicesValue} value={null} />
            <Cell label={m.intake.partsValue} value={null} />
            <Cell label={m.common.totalValue} value={null} />
          </tr>
          <tr>
            <Cell label={m.intake.customerApproval} value={null} />
            <Cell label={m.intake.approvedBy} value={null} />
            <Cell label={m.intake.approvalDate} value={null} />
          </tr>
        </tbody>
      </table>

      <table className="form-table signature-table">
        <tbody>
          <tr>
            <Cell label={m.intake.technicianSignature} value={null} />
            <Cell label={m.intake.releaseCheck} value={null} />
          </tr>
        </tbody>
      </table>
    </section>
  );
}

function ClientCopy({
  data,
  m,
}: {
  data: ServiceOrderDocumentData;
  m: ServiceOrderDocumentMessages;
}) {
  const assetTag = data.asset.patrimonyNumber ?? data.asset.tag;
  const requestedService = requestedServiceLabels(
    m,
    data.requestedServices,
  ).join(", ");
  return (
    <section className="page">
      <div className="copy-tag">{m.common.clientCopy}</div>
      <Header data={data} m={m} />

      <div className="section-title">{m.intake.intakeReceipt}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell
              label={m.common.serviceOrderNumber}
              value={data.serviceOrderNumber}
              mono
            />
            <Cell
              label={m.intake.receivedAt}
              value={formatInstant(data.openedAt, "date-time", {
                timeZone: data.timeZone,
              })}
            />
            <Cell label={m.intake.estimate} value={null} fillIn />
          </tr>
          <tr>
            <Cell label={m.common.customer} value={data.customer.name} />
            <Cell
              label={data.customer.taxIdLabel ?? m.common.customerDocument}
              value={data.customer.taxId}
            />
            <Cell label={m.common.requestedService} value={requestedService} />
          </tr>
        </tbody>
      </table>

      <div className="section-title">{m.intake.receivedEquipment}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <Cell label={m.common.equipment} value={data.asset.name} />
            <Cell label={m.intake.assetTag} value={assetTag} />
            <Cell
              label={m.common.serialNumber}
              value={data.asset.serialNumber}
            />
          </tr>
          <tr>
            <Cell
              label={m.common.manufacturer}
              value={data.asset.manufacturer}
            />
            <Cell label={m.common.model} value={data.asset.model} />
            <Cell label={m.intake.assetType} value={data.asset.type} />
          </tr>
        </tbody>
      </table>

      <div className="section-title">{m.intake.reportedProblemAndNotes}</div>
      <div className="notes-box">
        {[data.intake.claimedDefect, data.intake.clientVisibleNotes]
          .filter(Boolean)
          .join("\n")}
      </div>

      <div className="section-title">{m.intake.instructions}</div>
      <table className="form-table">
        <tbody>
          <tr>
            <td className="fine-print">
              <ol className="compact-list">
                <li>{m.intake.keepReceipt(data.serviceOrderNumber)}</li>
                <li>{m.intake.instructionIdentifies}</li>
                <li>{m.intake.instructionApproval}</li>
                <li>{m.intake.instructionReturn}</li>
                <li>{m.intake.instructionEstimate}</li>
              </ol>
            </td>
          </tr>
        </tbody>
      </table>

      <table className="form-table signature-table">
        <tbody>
          <tr>
            <Cell
              label={m.intake.receivedByLab}
              value={data.receiverName}
              fillIn
            />
            <Cell
              label={m.intake.deliveredBy}
              value={data.signatureDataUrl ? m.intake.signedDigitally : null}
              fillIn
            />
          </tr>
        </tbody>
      </table>
    </section>
  );
}

export type DocumentLanguageProps = {
  language?: DocumentLanguage;
};

export function ServiceOrderIntakeDocumentHtml({
  data,
  language = DEFAULT_DOCUMENT_LANGUAGE,
}: {
  data: ServiceOrderDocumentData;
} & DocumentLanguageProps) {
  const m = serviceOrderDocumentMessages(language);
  return (
    <html lang={language} data-pdf-layout="full-page">
      <head>
        <meta charSet="UTF-8" />
        <title>{m.intake.htmlTitle(data.serviceOrderNumber)}</title>
        <style
          dangerouslySetInnerHTML={{ __html: pageStylesFor(data.paper) }}
        />
      </head>
      <body>
        <main>
          <LabCopy data={data} m={m} />
          <ClientCopy data={data} m={m} />
        </main>
      </body>
    </html>
  );
}

export function ServiceOrderTagHtml({
  tag,
  language = DEFAULT_DOCUMENT_LANGUAGE,
}: {
  tag: ServiceOrderTagData;
} & DocumentLanguageProps) {
  const m = serviceOrderDocumentMessages(language);
  return (
    <html lang={language}>
      <head>
        <meta charSet="UTF-8" />
        <title>{m.tag.htmlTitle(tag.serviceOrderNumber)}</title>
        <style dangerouslySetInnerHTML={{ __html: pageStyles }} />
      </head>
      <body>
        <div className="tag">
          <div>
            <div className="tag-title">{tag.serviceOrderNumber}</div>
            <Field m={m} label={m.tag.customer} value={tag.customerName} />
            <Field m={m} label={m.tag.instrument} value={tag.assetName} />
            <Field
              m={m}
              label={m.tag.serialOrAssetNumber}
              value={tag.serialNumber ?? tag.patrimonyNumber}
            />
            <Field
              m={m}
              label={m.tag.receivedAt}
              value={formatInstant(tag.openedAt, "date-time", {
                timeZone: tag.timeZone,
              })}
            />
          </div>
          <div>
            {tag.qrCodeDataUrl ? (
              <img className="qr" src={tag.qrCodeDataUrl} alt="QR Code" />
            ) : null}
          </div>
        </div>
      </body>
    </html>
  );
}

function quoteLineDecision(
  item: ServiceOrderQuoteDocumentItem,
  quote: ServiceOrderQuoteData["quote"],
): QuoteItemDecision {
  if (!item.optional) return "required";
  if (item.id === undefined) return "offered";
  return quoteItemDecision(
    { id: item.id, optional: true },
    {
      status: quote.status ?? "sent",
      approvedOptionalItemIds: quote.approvedOptionalItemIds,
    },
  );
}

function QuoteTotalsBlock({
  data,
  m,
}: {
  data: ServiceOrderQuoteData;
  m: ServiceOrderDocumentMessages;
}) {
  const optionals = quoteTotals(
    data.quote.items.map((item) => ({
      type: "service",
      totalPriceCents: item.totalPriceCents,
      optional: item.optional,
    })),
  );
  if (optionals.optionalCount === 0) {
    return (
      <div className="total">
        {m.quote.totalPrefix}
        {money(data.quote.totalCents, data.currency)}
      </div>
    );
  }
  const approved = data.quote.status === "approved";
  const identified = data.quote.items.flatMap((item) =>
    item.id === undefined
      ? []
      : [
          {
            id: item.id,
            optional: item.optional,
            totalPriceCents: item.totalPriceCents,
          },
        ],
  );
  const approvedCents = approvedQuoteCents(
    data.quote,
    identified,
    data.quote.approvedOptionalItemIds ?? [],
  );
  return (
    <>
      <div className="total">
        {m.quote.totalWithoutOptionalsPrefix}
        {money(data.quote.totalCents, data.currency)}
      </div>
      <Field
        m={m}
        label={m.quote.optionalsOutsideTotal}
        value={money(optionals.optionalCents, data.currency)}
      />
      {approved ? (
        <div className="total">
          {m.quote.approvedWithOptionalsPrefix}{" "}
          {money(approvedCents, data.currency)}
        </div>
      ) : (
        <div className="optional-note">{m.quote.optionalsNote}</div>
      )}
    </>
  );
}

export function ServiceOrderQuoteHtml({
  data,
  language = DEFAULT_DOCUMENT_LANGUAGE,
}: {
  data: ServiceOrderQuoteData;
} & DocumentLanguageProps) {
  const m = serviceOrderDocumentMessages(language);
  return (
    <html lang={language}>
      <head>
        <meta charSet="UTF-8" />
        <title>
          {m.quote.htmlTitle(data.quote.quoteNumber, data.quote.version)}
        </title>
        <style
          dangerouslySetInnerHTML={{ __html: pageStylesFor(data.paper) }}
        />
      </head>
      <body>
        <main className="doc">
          <div className="header">
            <div>
              <h1 className="title">{m.quote.title}</h1>
              <Field
                m={m}
                label={m.quote.serviceOrder}
                value={data.serviceOrderNumber}
              />
              <Field
                m={m}
                label={m.quote.quote}
                value={`${data.quote.quoteNumber} v${data.quote.version}`}
              />
              <Field
                m={m}
                label={m.quote.validUntil}
                value={formatInstant(data.quote.validUntil, "date-time", {
                  timeZone: data.timeZone,
                })}
              />
            </div>
            <div>
              {data.qrCodeDataUrl ? (
                <img className="qr" src={data.qrCodeDataUrl} alt="QR Code" />
              ) : null}
            </div>
          </div>
          <div className="grid">
            <div>
              <div className="section-title">{m.quote.customerSection}</div>
              <Field m={m} label={m.quote.name} value={data.customer.name} />
              <Field
                m={m}
                label={data.customer.taxIdLabel ?? m.common.customerDocument}
                value={data.customer.taxId}
              />
            </div>
            <div>
              <div className="section-title">{m.quote.instrumentSection}</div>
              <Field m={m} label={m.quote.instrument} value={data.asset.name} />
              <Field
                m={m}
                label={m.quote.serial}
                value={data.asset.serialNumber}
              />
            </div>
          </div>
          <div className="section">
            <div className="section-title">{m.quote.diagnosis}</div>
            <div>{data.quote.diagnosis || data.intake.claimedDefect}</div>
          </div>
          <table className="quote-table">
            <thead>
              <tr>
                <th>{m.common.description}</th>
                <th className="num">{m.common.quantity}</th>
                <th>{m.common.unit}</th>
                <th className="num">{m.quote.unitPrice}</th>
                <th className="num">{m.quote.total}</th>
              </tr>
            </thead>
            <tbody>
              {data.quote.items.map((item, index) => {
                const decision = quoteLineDecision(item, data.quote);
                return (
                  <tr
                    key={item.id ?? index}
                    className={decision === "left_out" ? "left-out" : undefined}
                  >
                    <td>
                      {item.description}
                      {item.optional ? (
                        <span className="optional-tag">{m.quote.optional}</span>
                      ) : null}
                      {item.code ? (
                        <div className="item-code">
                          {m.quote.codePrefix}
                          {item.code}
                        </div>
                      ) : null}
                      {decision === "accepted" ? (
                        <div className="optional-note">{m.quote.accepted}</div>
                      ) : decision === "left_out" ? (
                        <div className="optional-note">{m.quote.leftOut}</div>
                      ) : null}
                    </td>
                    <td className="num">{m.formatQuantity(item.quantity)}</td>
                    <td>{item.unit}</td>
                    <td className="num">
                      {money(item.unitPriceCents, data.currency)}
                    </td>
                    <td className="num line-total">
                      {money(item.totalPriceCents, data.currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="section grid">
            <div>
              <Field
                m={m}
                label={m.quote.paymentTerms}
                value={data.quote.paymentTerms}
              />
              <Field
                m={m}
                label={m.quote.deliveryEstimate}
                value={data.quote.deliveryEstimate}
              />
              <Field
                m={m}
                label={m.quote.warranty}
                value={data.quote.warrantyTerms}
              />
            </div>
            <div>
              <Field
                m={m}
                label={m.common.services}
                value={money(data.quote.subtotalServicesCents, data.currency)}
              />
              <Field
                m={m}
                label={m.common.parts}
                value={money(data.quote.subtotalPartsCents, data.currency)}
              />
              <Field
                m={m}
                label={m.quote.freight}
                value={money(data.quote.freightCents, data.currency)}
              />
              <Field
                m={m}
                label={m.quote.discounts}
                value={money(data.quote.discountCents, data.currency)}
              />
              <QuoteTotalsBlock data={data} m={m} />
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}

export function ServiceOrderDeliveryReceiptHtml({
  data,
  language = DEFAULT_DOCUMENT_LANGUAGE,
}: {
  data: ServiceOrderDeliveryReceiptData;
} & DocumentLanguageProps) {
  const m = serviceOrderDocumentMessages(language);
  return (
    <html lang={language}>
      <head>
        <meta charSet="UTF-8" />
        <title>{m.receipt.htmlTitle(data.serviceOrderNumber)}</title>
        <style
          dangerouslySetInnerHTML={{ __html: pageStylesFor(data.paper) }}
        />
      </head>
      <body>
        <main>
          <DeliveryReceiptCopy data={data} m={m} copy="client" />
          <DeliveryReceiptCopy data={data} m={m} copy="lab" />
        </main>
      </body>
    </html>
  );
}
