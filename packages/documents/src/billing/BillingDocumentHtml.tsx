/** @jsxImportSource react */
import {
  getCountryProfile,
  IDENTIFIER_SCHEMES,
} from "@calibra-facil/shared/country";
import type { IdentifierSchemeKey } from "@calibra-facil/shared/country/types";
import {
  effectiveTaxCountry,
  type BillingPartySnapshot,
  type TaxCategory,
  type TaxType,
} from "@calibra-facil/shared/tax";
import {
  BILLING_DOCUMENT_MESSAGES,
  type BillingDocumentLanguage,
  type BillingDocumentMessages,
} from "./messages";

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

export type BillingDocumentPrintInput = {
  status: "DRAFT" | "ISSUED" | "PAID" | "OVERDUE" | "VOID";
  documentNumber: string | null;
  issueDate: string | null;
  dueDate: string;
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
};

const LOCALE: Record<BillingDocumentLanguage, string> = {
  "pt-BR": "pt-BR",
  en: "en-US",
  fr: "fr-CA",
  es: "es-MX",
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
  return "en";
}

function money(
  cents: number,
  currency: string,
  language: BillingDocumentLanguage,
) {
  return new Intl.NumberFormat(LOCALE[language], {
    style: "currency",
    currency,
  }).format(cents / 100);
}

function rate(value: string, language: BillingDocumentLanguage) {
  const [whole = "0", fraction = ""] = value.split(".");
  const separator = language === "en" ? "." : ",";
  return `${whole}${fraction ? `${separator}${fraction}` : ""}%`;
}

function dateText(value: string | null, language: BillingDocumentLanguage) {
  if (!value) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12),
  );
  return new Intl.DateTimeFormat(LOCALE[language], {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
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

function isSchemeKey(value: string): value is IdentifierSchemeKey {
  return value in IDENTIFIER_SCHEMES;
}

function identifierLines(
  party: BillingPartySnapshot,
  messages: BillingDocumentMessages,
  includeRegistrations: boolean,
): string[] {
  const printable = new Set<string>([
    ...getCountryProfile(party.country).printing.invoice,
    "EU_VAT",
    "GB_VAT",
  ]);
  const lines = party.identifiers
    .filter((identifier) => printable.has(identifier.scheme))
    .map((identifier) => {
      const label = isSchemeKey(identifier.scheme)
        ? IDENTIFIER_SCHEMES[identifier.scheme].localName
        : identifier.scheme;
      return `${label}: ${identifier.display}`;
    });
  if (!includeRegistrations) return lines;
  const printed = new Set(
    party.identifiers.map((identifier) => identifier.value),
  );
  for (const registration of party.taxRegistrations) {
    if (printed.has(registration.registrationNumber)) continue;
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
  const title = isInvoice ? messages.invoiceTitle : messages.statementTitle;
  const format = (cents: number) => money(cents, data.currency, language);
  const hasTax = data.taxSummary.length > 0;
  return (
    <html lang={language}>
      <head>
        <meta charSet="utf-8" />
        <title>{`${title} ${data.documentNumber ?? ""}`.trim()}</title>
        <style>{styles}</style>
      </head>
      <body>
        <div className="head">
          <div>
            <div className="party-name">{data.seller.name}</div>
            {addressLines(data.seller).map((line) => (
              <div key={line} className="muted">
                {line}
              </div>
            ))}
            {identifierLines(data.seller, messages, true).map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
          <div className="title">
            <h1>{title}</h1>
            {data.status === "DRAFT" ? (
              <span className="stamp">{messages.draft}</span>
            ) : null}
            {data.status === "VOID" ? (
              <span className="stamp">{messages.voided}</span>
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
                    <td>{dateText(data.issueDate, language)}</td>
                  </tr>
                ) : null}
                <tr>
                  <td className="muted">{messages.dueDate}</td>
                  <td>{dateText(data.dueDate, language)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="parties">
          <div>
            <div className="label">{messages.buyer}</div>
            <div className="party-name">{data.buyer.name}</div>
            {addressLines(data.buyer).map((line) => (
              <div key={line} className="muted">
                {line}
              </div>
            ))}
            {identifierLines(data.buyer, messages, false).map((line) => (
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
                    {money(
                      data.taxCurrencyTaxCents,
                      data.taxCurrency,
                      language,
                    )}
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

        {data.notes ? (
          <div className="mentions">
            <div className="label">{messages.notes}</div>
            <p>{data.notes}</p>
          </div>
        ) : null}

        {isInvoice ? null : (
          <div className="notice">{messages.statementNotice}</div>
        )}
      </body>
    </html>
  );
}
