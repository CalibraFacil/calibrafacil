import { EINVOICE_FORMAT_SPECS, type EInvoiceFormat } from "./formats.js";
import {
  EINVOICE_TYPE_CODES,
  type EInvoice,
  type EInvoiceParty,
  type VatCategoryCode,
} from "./model.js";
import { amount, el, leaf, serializeXml, type XmlNode } from "./xml.js";

const NS = {
  invoice: "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2",
  creditNote: "urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2",
  cac: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
  cbc: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
};

function taxScheme(id: string): XmlNode {
  return el("cac:TaxScheme", null, leaf("cbc:ID", id));
}

function taxCategory(
  name: string,
  category: VatCategoryCode,
  ratePercent: string | null,
  exemption: { reason: string | null; code: string | null } | null,
): XmlNode {
  return el(
    name,
    null,
    leaf("cbc:ID", category),
    leaf("cbc:Percent", ratePercent),
    leaf("cbc:TaxExemptionReasonCode", exemption?.code),
    leaf("cbc:TaxExemptionReason", exemption?.reason),
    taxScheme("VAT"),
  );
}

function party(source: EInvoiceParty, seller: boolean): XmlNode {
  const address = source.address;
  return el(
    "cac:Party",
    null,
    source.electronicAddress &&
      leaf("cbc:EndpointID", source.electronicAddress.value, {
        schemeID: source.electronicAddress.scheme,
      }),
    source.identifiers.map((identifier) =>
      el(
        "cac:PartyIdentification",
        null,
        leaf("cbc:ID", identifier.value, { schemeID: identifier.scheme }),
      ),
    ),
    source.tradingName &&
      el("cac:PartyName", null, leaf("cbc:Name", source.tradingName)),
    el(
      "cac:PostalAddress",
      null,
      leaf("cbc:StreetName", address.line1),
      leaf("cbc:AdditionalStreetName", address.line2),
      leaf("cbc:CityName", address.city),
      leaf("cbc:PostalZone", address.postalCode),
      leaf("cbc:CountrySubentity", address.subdivision),
      address.line3 &&
        el("cac:AddressLine", null, leaf("cbc:Line", address.line3)),
      el("cac:Country", null, leaf("cbc:IdentificationCode", address.country)),
    ),
    source.vatId &&
      el(
        "cac:PartyTaxScheme",
        null,
        leaf("cbc:CompanyID", source.vatId),
        taxScheme("VAT"),
      ),
    seller &&
      source.taxRegistration &&
      el(
        "cac:PartyTaxScheme",
        null,
        leaf("cbc:CompanyID", source.taxRegistration),
        taxScheme("FC"),
      ),
    el(
      "cac:PartyLegalEntity",
      null,
      leaf("cbc:RegistrationName", source.name),
      source.legalRegistration &&
        leaf("cbc:CompanyID", source.legalRegistration.value, {
          schemeID: source.legalRegistration.scheme,
        }),
    ),
    source.contact &&
      el(
        "cac:Contact",
        null,
        leaf("cbc:Name", source.contact.name),
        leaf("cbc:Telephone", source.contact.phone),
        leaf("cbc:ElectronicMail", source.contact.email),
      ),
  );
}

export function serializeUbl(
  invoice: EInvoice,
  format: EInvoiceFormat,
): string {
  const spec = EINVOICE_FORMAT_SPECS[format];
  const credit = invoice.kind === "credit_note";
  const currency = invoice.currency;
  const amountLeaf = (name: string, cents: number, currencyId?: string) =>
    leaf(name, amount(cents), { currencyID: currencyId ?? currency });
  const totals = invoice.totals;

  const root = el(
    credit ? "CreditNote" : "Invoice",
    {
      xmlns: credit ? NS.creditNote : NS.invoice,
      "xmlns:cac": NS.cac,
      "xmlns:cbc": NS.cbc,
    },
    leaf("cbc:CustomizationID", spec.specificationId),
    leaf("cbc:ProfileID", spec.businessProcessId),
    leaf("cbc:ID", invoice.number),
    leaf("cbc:IssueDate", invoice.issueDate),
    !credit && leaf("cbc:DueDate", invoice.dueDate),
    leaf(
      credit ? "cbc:CreditNoteTypeCode" : "cbc:InvoiceTypeCode",
      EINVOICE_TYPE_CODES[invoice.kind],
    ),
    invoice.notes.map((note) => leaf("cbc:Note", note.text)),
    leaf("cbc:DocumentCurrencyCode", currency),
    leaf("cbc:TaxCurrencyCode", invoice.taxCurrency),
    leaf("cbc:BuyerReference", invoice.buyerReference),
    invoice.purchaseOrderReference &&
      el(
        "cac:OrderReference",
        null,
        leaf("cbc:ID", invoice.purchaseOrderReference),
      ),
    invoice.precedingInvoice &&
      el(
        "cac:BillingReference",
        null,
        el(
          "cac:InvoiceDocumentReference",
          null,
          leaf("cbc:ID", invoice.precedingInvoice.number),
          leaf("cbc:IssueDate", invoice.precedingInvoice.issueDate),
        ),
      ),
    el("cac:AccountingSupplierParty", null, party(invoice.seller, true)),
    el("cac:AccountingCustomerParty", null, party(invoice.buyer, false)),
    invoice.deliveryDate &&
      el(
        "cac:Delivery",
        null,
        leaf("cbc:ActualDeliveryDate", invoice.deliveryDate),
      ),
    invoice.payment &&
      el(
        "cac:PaymentMeans",
        null,
        leaf("cbc:PaymentMeansCode", invoice.payment.meansCode),
        credit && leaf("cbc:PaymentDueDate", invoice.dueDate),
        leaf("cbc:PaymentID", invoice.payment.remittance),
        el(
          "cac:PayeeFinancialAccount",
          null,
          leaf("cbc:ID", invoice.payment.iban),
          leaf("cbc:Name", invoice.payment.accountName),
          invoice.payment.bic &&
            el(
              "cac:FinancialInstitutionBranch",
              null,
              leaf("cbc:ID", invoice.payment.bic),
            ),
        ),
      ),
    invoice.allowances.map((allowance) =>
      el(
        "cac:AllowanceCharge",
        null,
        leaf("cbc:ChargeIndicator", "false"),
        leaf("cbc:AllowanceChargeReasonCode", allowance.reasonCode),
        leaf("cbc:AllowanceChargeReason", allowance.reason),
        amountLeaf("cbc:Amount", allowance.amountCents),
        taxCategory(
          "cac:TaxCategory",
          allowance.category,
          allowance.ratePercent,
          null,
        ),
      ),
    ),
    el(
      "cac:TaxTotal",
      null,
      amountLeaf("cbc:TaxAmount", totals.taxCents),
      invoice.vatBreakdown.map((row) =>
        el(
          "cac:TaxSubtotal",
          null,
          amountLeaf("cbc:TaxableAmount", row.taxableCents),
          amountLeaf("cbc:TaxAmount", row.taxCents),
          taxCategory("cac:TaxCategory", row.category, row.ratePercent, {
            reason: row.exemptionReason,
            code: row.exemptionCode,
          }),
        ),
      ),
    ),
    invoice.taxCurrency &&
      totals.taxInTaxCurrencyCents !== null &&
      el(
        "cac:TaxTotal",
        null,
        amountLeaf(
          "cbc:TaxAmount",
          totals.taxInTaxCurrencyCents,
          invoice.taxCurrency,
        ),
      ),
    el(
      "cac:LegalMonetaryTotal",
      null,
      amountLeaf("cbc:LineExtensionAmount", totals.lineCents),
      amountLeaf("cbc:TaxExclusiveAmount", totals.taxExclusiveCents),
      amountLeaf("cbc:TaxInclusiveAmount", totals.taxInclusiveCents),
      totals.allowanceCents !== 0 &&
        amountLeaf("cbc:AllowanceTotalAmount", totals.allowanceCents),
      totals.prepaidCents !== 0 &&
        amountLeaf("cbc:PrepaidAmount", totals.prepaidCents),
      amountLeaf("cbc:PayableAmount", totals.payableCents),
    ),
    invoice.lines.map((line) =>
      el(
        credit ? "cac:CreditNoteLine" : "cac:InvoiceLine",
        null,
        leaf("cbc:ID", line.id),
        leaf(
          credit ? "cbc:CreditedQuantity" : "cbc:InvoicedQuantity",
          String(line.quantity),
          {
            unitCode: line.unitCode,
          },
        ),
        amountLeaf("cbc:LineExtensionAmount", line.netCents),
        el(
          "cac:Item",
          null,
          leaf("cbc:Name", line.name),
          taxCategory(
            "cac:ClassifiedTaxCategory",
            line.category,
            line.ratePercent,
            null,
          ),
        ),
        el("cac:Price", null, amountLeaf("cbc:PriceAmount", line.priceCents)),
      ),
    ),
  );
  return serializeXml(root);
}
