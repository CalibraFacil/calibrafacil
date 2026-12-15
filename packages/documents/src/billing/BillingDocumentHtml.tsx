/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import {
  formatCalendarDate,
  formatMoney,
  withFormatLocale,
} from "@calibra-facil/shared/format";
import type { PaperSize } from "@calibra-facil/shared/paper-size";
import {
  billingPartyNames,
  effectiveTaxCountry,
  type BillingPartySnapshot,
  type TaxCategory,
  type TaxType,
} from "@calibra-facil/shared/tax";
import {
  BILLING_DOCUMENT_MESSAGES,
  type BillingDocumentLanguage,
  type BillingDocumentMessages,
} from "./messages.js";

export const IN_APP_INVOICE_COUNTRIES = [
  "CA",
  "US",
  "GB",
  "IE",
  "AT",
  "NL",
  "DE",
  "FR",
];

export type PrintedIdentifier = { label: string; display: string };

export type CreditedDocumentReference = {
  documentNumber: string | null;
  issueDate: string | null;
  reason: string;
};

export type ClearancePrint = {
  title: string;
  legend: string;
  rows: Array<{ label: string; value: string; long?: boolean }>;
  verificationUrl: string | null;
  qrLabel: string | null;
  qrCodeDataUrl?: string | null;
};

export type BillingDocumentPrintInput = {
  kind?: "invoice" | "credit_note";
  clearance?: ClearancePrint | null;
  credited?: CreditedDocumentReference | null;
  printedIdentifiers: {
    seller: PrintedIdentifier[];
    buyer: PrintedIdentifier[];
  };
  status: "DRAFT" | "ISSUED" | "PAID" | "OVERDUE" | "VOID";
  documentNumber: string | null;
  issueDate: string | null;
  dueDate: string | null;
  currency: string;
  seller: BillingPartySnapshot;
  buyer: BillingPartySnapshot;
  items: Array<{
    description: string;
    quantity: number;
    unitPriceCents: number;
    totalCents: number;
    taxes: Array<{
      taxType: TaxType;
      category: TaxCategory;
      ratePercent: string;
      jurisdiction: string | null;
    }>;
  }>;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  taxSummary: Array<{
    taxType: TaxType;
    category: TaxCategory;
    ratePercent: string;
    jurisdiction: string | null;
    baseCents: number;
    taxCents: number;
  }>;
  taxCurrency: string | null;
  taxCurrencyRate: string | null;
  taxCurrencyRateSource: string | null;
  taxCurrencyTaxCents: number | null;
  legalMentions: Array<{ key: string; text: string }>;
  notes: string | null;
  paper?: PaperSize;
};

const LOCALE: Record<BillingDocumentLanguage, string> = {
  "pt-BR": "pt-BR",
  en: "en-US",
  fr: "fr-CA",
  es: "es-MX",
  de: "de-DE",
};

const TAX_TYPE_LABEL: Record<TaxType, string> = {
  VAT: "VAT",
  GST: "GST",
  HST: "HST",
  PST: "PST",
  QST: "QST",
  IVA: "IVA",
  US_SALES_TAX: "",
};

const LOCAL_VAT_LABEL: Partial<Record<string, string>> = {
  FR: "TVA",
  BE: "TVA / BTW",
  DE: "USt.",
  AT: "USt.",
  NL: "btw",
  ES: "IVA",
  PT: "IVA",
  IT: "IVA",
  PL: "VAT",
  IE: "VAT",
  GB: "VAT",
};

export function billingDocumentLanguage(
  sellerCountry: string | null | undefined,
  buyerSubdivision: string | null | undefined,
): BillingDocumentLanguage {
  const country = effectiveTaxCountry(sellerCountry);
  if (country === "BR") return "pt-BR";
  if (country === "FR" || (country === "CA" && buyerSubdivision === "CA-QC"))
    return "fr";
  if (country === "MX" || country === "ES") return "es";
  if (country === "DE" || country === "AT") return "de";
  return "en";
}

function money(cents: number, currency: string) {
  return formatMoney(cents, currency);
}

function rate(value: string, language: BillingDocumentLanguage) {
  const [whole = "0", fraction = ""] = value.split(".");
  const separator = language === "en" ? "." : ",";
  return `${whole}${fraction ? `${separator}${fraction}` : ""}%`;
}

function dateText(value: string | null) {
  if (!value) return "";
  return formatCalendarDate(value, "date", { timeZone: "UTC" });
}

export function taxLineLabel(
  line: {
    taxType: TaxType;
    category: TaxCategory;
    ratePercent: string;
    jurisdiction: string | null;
  },
  sellerCountry: string,
  language: BillingDocumentLanguage,
  messages: BillingDocumentMessages,
): string {
  const base =
    line.taxType === "VAT"
      ? (LOCAL_VAT_LABEL[sellerCountry] ?? "VAT")
      : line.taxType === "US_SALES_TAX"
        ? `${messages.salesTax}${line.jurisdiction ? ` ${line.jurisdiction.replace(/^US-/, "")}` : ""}`
        : TAX_TYPE_LABEL[line.taxType];
  if (line.category === "standard")
    return `${base} ${rate(line.ratePercent, language)}`;
  return `${base} ${messages.categories[line.category].toLowerCase()}`;
}

function identifierLines(
  printed: readonly PrintedIdentifier[],
  party: BillingPartySnapshot,
  messages: BillingDocumentMessages,
  includeRegistrations: boolean,
): string[] {
  const lines = printed.map(
    (identifier) => `${identifier.label}: ${identifier.display}`,
  );
  if (!includeRegistrations) return lines;
  const shown = new Set(
    printed.map((identifier) => identifier.display.replace(/\s/g, "")),
  );
  for (const registration of party.taxRegistrations) {
    if (shown.has(registration.registrationNumber.replace(/\s/g, ""))) continue;
    const taxType =
      registration.taxType === "US_SALES_TAX"
        ? messages.salesTax
        : registration.taxType;
    lines.push(
      `${messages.registration(taxType, registration.subdivision)}: ${registration.registrationNumber}`,
    );
  }
  return lines;
}

function addressLines(party: BillingPartySnapshot): string[] {
  const address = party.address;
  const street = [address.street, address.number].filter(Boolean).join(", ");
  const locality = [
    address.postalCode,
    address.city,
    address.subdivision?.replace(/^[A-Z]{2}-/, ""),
  ]
    .filter(Boolean)
    .join(" ");
  return [
    street,
    address.complement,
    address.locality,
    locality,
    address.country,
  ].filter((line): line is string => Boolean(line && line.trim()));
}

const styles = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #111; font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; line-height: 1.4; }
  .head { display: flex; justify-content: space-between; gap: 8mm; margin-bottom: 7mm; }
  .party-name { font-size: 12pt; font-weight: 700; }
  .muted { color: #555; }
  .title { text-align: right; }
  .title h1 { margin: 0 0 2mm; font-size: 16pt; }
  .stamp { display: inline-block; border: 1px solid #b00; color: #b00; padding: 0.5mm 2mm; font-weight: 700; font-size: 8pt; text-transform: uppercase; }
  .meta { border-collapse: collapse; margin-left: auto; }
  .meta td { padding: 0.4mm 0 0.4mm 4mm; text-align: right; }
  .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; margin-bottom: 6mm; }
  .label { font-size: 7.5pt; text-transform: uppercase; letter-spacing: 0.04em; color: #555; margin-bottom: 1mm; }
  table.lines { width: 100%; border-collapse: collapse; }
  table.lines th { text-align: left; font-size: 7.5pt; text-transform: uppercase; color: #555; border-bottom: 1px solid #111; padding: 1.5mm 1mm; }
  table.lines td { border-bottom: 1px solid #ddd; padding: 1.5mm 1mm; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .totals { display: flex; justify-content: flex-end; margin-top: 4mm; }
  .totals table { border-collapse: collapse; min-width: 75mm; }
  .totals td { padding: 0.8mm 1mm; }
  .totals .grand td { border-top: 1px solid #111; font-weight: 700; font-size: 11pt; }
  .summary { margin-top: 6mm; }
  .mentions { margin-top: 6mm; font-size: 8.5pt; }
  .mentions p { margin: 0 0 1.2mm; }
  .notice { margin-top: 4mm; font-size: 8pt; color: #555; }
`;

function ClearanceBlock({ clearance }: { clearance: ClearancePrint }) {
  return (
    <div className="clearance">
      {clearance.qrCodeDataUrl ? (
        <div className="qr">
          <img src={clearance.qrCodeDataUrl} alt="" />
          {clearance.qrLabel ? <div>{clearance.qrLabel}</div> : null}
        </div>
      ) : null}
      <div className="data">
        <div className="label">{clearance.title}</div>
        <table>
          <tbody>
            {clearance.rows.map((row) => (
              <tr key={row.label}>
                <td className="key">{row.label}</td>
                <td className={row.long ? "long" : undefined}>{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="legend">{clearance.legend}</div>
      </div>
    </div>
  );
}

const clearanceStyles = `
  .clearance { margin-top: 6mm; border: 1px solid #bbb; padding: 3mm; display: flex; gap: 4mm; break-inside: avoid; }
  .clearance .qr { flex: none; width: 32mm; text-align: center; font-size: 7pt; word-break: break-all; }
  .clearance .qr img { width: 32mm; height: 32mm; display: block; }
  .clearance .data { flex: 1; min-width: 0; font-size: 7.5pt; }
  .clearance .data table { border-collapse: collapse; width: 100%; }
  .clearance .data td { padding: 0.3mm 1mm 0.3mm 0; vertical-align: top; }
  .clearance .data td.key { color: #555; white-space: nowrap; width: 1%; }
  .clearance .long { font-family: "Courier New", monospace; font-size: 6pt; word-break: break-all; }
  .clearance .legend { margin-top: 1.5mm; font-weight: 700; }
`;

function stylesFor(
  paper: PaperSize | null | undefined,
  clearance: boolean,
): string {
  const sheet =
    paper === "Letter" ? styles.replace("size: A4;", "size: letter;") : styles;
  return clearance ? `${sheet}${clearanceStyles}` : sheet;
}

export function BillingDocumentHtml({
  data,
  language,
}: {
  data: BillingDocumentPrintInput;
  language: BillingDocumentLanguage;
}) {
  const messages = BILLING_DOCUMENT_MESSAGES[language];
  const sellerCountry = effectiveTaxCountry(data.seller.country);
  const isInvoice = IN_APP_INVOICE_COUNTRIES.includes(sellerCountry);
  const isCredit = data.kind === "credit_note";
  const title = isCredit
    ? isInvoice
      ? messages.creditNoteTitle
      : messages.creditStatementTitle
    : isInvoice
      ? messages.invoiceTitle
      : messages.statementTitle;
  const credited = isCredit ? (data.credited ?? null) : null;
  const creditedValue = credited
    ? [
        credited.documentNumber,
        credited.issueDate ? dateText(credited.issueDate) : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const format = (cents: number) => money(cents, data.currency);
  const hasTax = data.taxSummary.length > 0;
  return (
    <html lang={language}>
      <head>
        <meta charSet="utf-8" />
        <title>{`${title} ${data.documentNumber ?? ""}`.trim()}</title>
        <style>{stylesFor(data.paper, Boolean(data.clearance))}</style>
      </head>
      <body>
        <div className="head">
          <div>
            <div className="party-name">
              {billingPartyNames(data.seller).legalName}
            </div>
            {addressLines(data.seller).map((line) => (
              <div key={line} className="muted">
                {line}
              </div>
            ))}
            {identifierLines(
              data.printedIdentifiers.seller,
              data.seller,
              messages,
              true,
            ).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
          <div className="title">
            <h1>{title}</h1>
            {data.status === "DRAFT" ? (
              <span className="stamp">{messages.draft}</span>
            ) : null}
            {data.status === "VOID" ? (
              <span className="stamp">
                {isCredit ? messages.creditNoteVoided : messages.voided}
              </span>
            ) : null}
            <table className="meta">
              <tbody>
                {data.documentNumber ? (
                  <tr>
                    <td className="muted">{messages.number}</td>
                    <td>{data.documentNumber}</td>
                  </tr>
                ) : null}
                {data.issueDate ? (
                  <tr>
                    <td className="muted">{messages.issueDate}</td>
                    <td>{dateText(data.issueDate)}</td>
                  </tr>
                ) : null}
                {credited && creditedValue ? (
                  <tr>
                    <td className="muted">
                      {isInvoice
                        ? messages.creditedInvoice
                        : messages.creditedStatement}
                    </td>
                    <td>{creditedValue}</td>
                  </tr>
                ) : null}
                {data.dueDate ? (
                  <tr>
                    <td className="muted">{messages.dueDate}</td>
                    <td>{dateText(data.dueDate)}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="parties">
          <div>
            <div className="label">{messages.buyer}</div>
            <div className="party-name">
              {billingPartyNames(data.buyer).legalName}
            </div>
            {addressLines(data.buyer).map((line) => (
              <div key={line} className="muted">
                {line}
              </div>
            ))}
            {identifierLines(
              data.printedIdentifiers.buyer,
              data.buyer,
              messages,
              false,
            ).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        </div>

        <table className="lines">
          <thead>
            <tr>
              <th>{messages.description}</th>
              <th className="num">{messages.quantity}</th>
              <th className="num">{messages.unitPrice}</th>
              {hasTax ? <th>{messages.tax}</th> : null}
              <th className="num">{messages.amount}</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item, index) => (
              <tr key={`${index}-${item.description}`}>
                <td>{item.description}</td>
                <td className="num">{item.quantity}</td>
                <td className="num">{format(item.unitPriceCents)}</td>
                {hasTax ? (
                  <td>
                    {item.taxes.length === 0
                      ? messages.noTax
                      : item.taxes
                          .map((tax) =>
                            taxLineLabel(
                              tax,
                              sellerCountry,
                              language,
                              messages,
                            ),
                          )
                          .join(" + ")}
                  </td>
                ) : null}
                <td className="num">{format(item.totalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="totals">
          <table>
            <tbody>
              <tr>
                <td>{messages.subtotal}</td>
                <td className="num">{format(data.subtotalCents)}</td>
              </tr>
              {data.discountCents > 0 ? (
                <tr>
                  <td>{messages.discount}</td>
                  <td className="num">-{format(data.discountCents)}</td>
                </tr>
              ) : null}
              {data.taxSummary.map((row) => (
                <tr
                  key={`${row.taxType}-${row.category}-${row.ratePercent}-${row.jurisdiction ?? ""}`}
                >
                  <td>
                    {taxLineLabel(row, sellerCountry, language, messages)}
                    <span className="muted">
                      {` (${messages.taxBase} ${format(row.baseCents)})`}
                    </span>
                  </td>
                  <td className="num">{format(row.taxCents)}</td>
                </tr>
              ))}
              <tr className="grand">
                <td>{messages.total}</td>
                <td className="num">{format(data.totalCents)}</td>
              </tr>
              {data.taxCurrency && data.taxCurrencyTaxCents !== null ? (
                <tr>
                  <td>
                    {messages.taxIn(data.taxCurrency)}
                    <span className="muted">
                      {` (${messages.exchangeRate} ${data.taxCurrencyRate ?? ""}${
                        data.taxCurrencyRateSource
                          ? `, ${messages.rateSource}: ${data.taxCurrencyRateSource}`
                          : ""
                      })`}
                    </span>
                  </td>
                  <td className="num">
                    {money(data.taxCurrencyTaxCents, data.taxCurrency)}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {data.legalMentions.length > 0 ? (
          <div className="mentions">
            {data.legalMentions.map((mention) => (
              <p key={`${mention.key}-${mention.text}`}>{mention.text}</p>
            ))}
          </div>
        ) : null}

        {credited ? (
          <div className="mentions">
            <div className="label">{messages.creditReason}</div>
            <p>{credited.reason}</p>
          </div>
        ) : null}

        {data.notes ? (
          <div className="mentions">
            <div className="label">{messages.notes}</div>
            <p>{data.notes}</p>
          </div>
        ) : null}

        {data.clearance ? (
          <ClearanceBlock clearance={data.clearance} />
        ) : isInvoice ? null : (
          <div className="notice">
            {isCredit
              ? messages.creditStatementNotice
              : messages.statementNotice}
          </div>
        )}
      </body>
    </html>
  );
}

const ENGLISH_LOCALE_BY_COUNTRY: Partial<Record<string, string>> = {
  GB: "en-GB",
  IE: "en-IE",
  CA: "en-CA",
};

export function formatLocaleFor(
  language: BillingDocumentLanguage,
  sellerCountry: string | null | undefined,
): string {
  const country = effectiveTaxCountry(sellerCountry);
  if (language === "en") return ENGLISH_LOCALE_BY_COUNTRY[country] ?? LOCALE.en;
  if (language === "fr") return country === "CA" ? "fr-CA" : "fr-FR";
  if (language === "es") return country === "ES" ? "es-ES" : LOCALE.es;
  if (language === "de") return country === "AT" ? "de-AT" : LOCALE.de;
  return LOCALE[language];
}

export function renderBillingDocumentHtml(
  data: BillingDocumentPrintInput,
): string {
  const language = billingDocumentLanguage(
    data.seller.country,
    data.buyer.address.subdivision,
  );
  return withFormatLocale(formatLocaleFor(language, data.seller.country), () =>
    renderToStaticMarkup(
      <BillingDocumentHtml data={data} language={language} />,
    ),
  );
}
