import { EINVOICE_FORMAT_SPECS, type EInvoiceFormat } from "./formats.js";
import {
  EINVOICE_TYPE_CODES,
  type EInvoice,
  type EInvoiceParty,
} from "./model.js";
import {
  amount,
  compactDate,
  el,
  leaf,
  serializeXml,
  type XmlNode,
} from "./xml.js";

const NS = {
  rsm: "urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100",
  ram: "urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100",
  qdt: "urn:un:unece:uncefact:data:standard:QualifiedDataType:100",
  udt: "urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100",
};

function money(name: string, cents: number, currencyId?: string) {
  return leaf(
    name,
    amount(cents),
    currencyId ? { currencyID: currencyId } : null,
  );
}

function dateTime(name: string, isoDate: string): XmlNode {
  return el(
    name,
    null,
    leaf("udt:DateTimeString", compactDate(isoDate), { format: "102" }),
  );
}

function tradeParty(
  name: string,
  party: EInvoiceParty,
  seller: boolean,
): XmlNode {
  const address = party.address;
  return el(
    name,
    null,
    party.identifiers.map((identifier) =>
      leaf("ram:GlobalID", identifier.value, { schemeID: identifier.scheme }),
    ),
    leaf("ram:Name", party.name),
    (party.legalRegistration || party.tradingName) &&
      el(
        "ram:SpecifiedLegalOrganization",
        null,
        party.legalRegistration &&
          leaf("ram:ID", party.legalRegistration.value, {
            schemeID: party.legalRegistration.scheme,
          }),
        leaf("ram:TradingBusinessName", party.tradingName),
      ),
    party.contact &&
      el(
        "ram:DefinedTradeContact",
        null,
        leaf("ram:PersonName", party.contact.name),
        party.contact.phone &&
          el(
            "ram:TelephoneUniversalCommunication",
            null,
            leaf("ram:CompleteNumber", party.contact.phone),
          ),
        party.contact.email &&
          el(
            "ram:EmailURIUniversalCommunication",
            null,
            leaf("ram:URIID", party.contact.email),
          ),
      ),
    el(
      "ram:PostalTradeAddress",
      null,
      leaf("ram:PostcodeCode", address.postalCode),
      leaf("ram:LineOne", address.line1),
      leaf("ram:LineTwo", address.line2),
      leaf("ram:LineThree", address.line3),
      leaf("ram:CityName", address.city),
      leaf("ram:CountryID", address.country),
      leaf("ram:CountrySubDivisionName", address.subdivision),
    ),
    party.electronicAddress &&
      el(
        "ram:URIUniversalCommunication",
        null,
        leaf("ram:URIID", party.electronicAddress.value, {
          schemeID: party.electronicAddress.scheme,
        }),
      ),
    party.vatId &&
      el(
        "ram:SpecifiedTaxRegistration",
        null,
        leaf("ram:ID", party.vatId, { schemeID: "VA" }),
      ),
    seller &&
      party.taxRegistration &&
      el(
        "ram:SpecifiedTaxRegistration",
        null,
        leaf("ram:ID", party.taxRegistration, { schemeID: "FC" }),
      ),
  );
}

export function serializeCii(
  invoice: EInvoice,
  format: EInvoiceFormat,
): string {
  const spec = EINVOICE_FORMAT_SPECS[format];
  const currency = invoice.currency;
  const totals = invoice.totals;

  const root = el(
    "rsm:CrossIndustryInvoice",
    {
      "xmlns:rsm": NS.rsm,
      "xmlns:ram": NS.ram,
      "xmlns:qdt": NS.qdt,
      "xmlns:udt": NS.udt,
    },
    el(
      "rsm:ExchangedDocumentContext",
      null,
      spec.businessProcessId &&
        el(
          "ram:BusinessProcessSpecifiedDocumentContextParameter",
          null,
          leaf("ram:ID", spec.businessProcessId),
        ),
      el(
        "ram:GuidelineSpecifiedDocumentContextParameter",
        null,
        leaf("ram:ID", spec.specificationId),
      ),
    ),
    el(
      "rsm:ExchangedDocument",
      null,
      leaf("ram:ID", invoice.number),
      leaf("ram:TypeCode", EINVOICE_TYPE_CODES[invoice.kind]),
      dateTime("ram:IssueDateTime", invoice.issueDate),
      invoice.notes.map((note) =>
        el(
          "ram:IncludedNote",
          null,
          leaf("ram:Content", note.text),
          leaf("ram:SubjectCode", note.subjectCode),
        ),
      ),
    ),
    el(
      "rsm:SupplyChainTradeTransaction",
      null,
      invoice.lines.map((line) =>
        el(
          "ram:IncludedSupplyChainTradeLineItem",
          null,
          el(
            "ram:AssociatedDocumentLineDocument",
            null,
            leaf("ram:LineID", line.id),
          ),
          el("ram:SpecifiedTradeProduct", null, leaf("ram:Name", line.name)),
          el(
            "ram:SpecifiedLineTradeAgreement",
            null,
            el(
              "ram:NetPriceProductTradePrice",
              null,
              money("ram:ChargeAmount", line.priceCents),
            ),
          ),
          el(
            "ram:SpecifiedLineTradeDelivery",
            null,
            leaf("ram:BilledQuantity", String(line.quantity), {
              unitCode: line.unitCode,
            }),
          ),
          el(
            "ram:SpecifiedLineTradeSettlement",
            null,
            el(
              "ram:ApplicableTradeTax",
              null,
              leaf("ram:TypeCode", "VAT"),
              leaf("ram:CategoryCode", line.category),
              leaf("ram:RateApplicablePercent", line.ratePercent),
            ),
            el(
              "ram:SpecifiedTradeSettlementLineMonetarySummation",
              null,
              money("ram:LineTotalAmount", line.netCents),
            ),
          ),
        ),
      ),
      el(
        "ram:ApplicableHeaderTradeAgreement",
        null,
        leaf("ram:BuyerReference", invoice.buyerReference),
        tradeParty("ram:SellerTradeParty", invoice.seller, true),
        tradeParty("ram:BuyerTradeParty", invoice.buyer, false),
        invoice.purchaseOrderReference &&
          el(
            "ram:BuyerOrderReferencedDocument",
            null,
            leaf("ram:IssuerAssignedID", invoice.purchaseOrderReference),
          ),
      ),
      el(
        "ram:ApplicableHeaderTradeDelivery",
        null,
        invoice.deliveryDate &&
          el(
            "ram:ActualDeliverySupplyChainEvent",
            null,
            dateTime("ram:OccurrenceDateTime", invoice.deliveryDate),
          ),
      ),
      el(
        "ram:ApplicableHeaderTradeSettlement",
        null,
        leaf("ram:PaymentReference", invoice.payment?.remittance),
        leaf("ram:TaxCurrencyCode", invoice.taxCurrency),
        leaf("ram:InvoiceCurrencyCode", currency),
        invoice.payment &&
          el(
            "ram:SpecifiedTradeSettlementPaymentMeans",
            null,
            leaf("ram:TypeCode", invoice.payment.meansCode),
            el(
              "ram:PayeePartyCreditorFinancialAccount",
              null,
              leaf("ram:IBANID", invoice.payment.iban),
              leaf("ram:AccountName", invoice.payment.accountName),
            ),
            invoice.payment.bic &&
              el(
                "ram:PayeeSpecifiedCreditorFinancialInstitution",
                null,
                leaf("ram:BICID", invoice.payment.bic),
              ),
          ),
        invoice.vatBreakdown.map((row) =>
          el(
            "ram:ApplicableTradeTax",
            null,
            money("ram:CalculatedAmount", row.taxCents),
            leaf("ram:TypeCode", "VAT"),
            leaf("ram:ExemptionReason", row.exemptionReason),
            money("ram:BasisAmount", row.taxableCents),
            leaf("ram:CategoryCode", row.category),
            leaf("ram:ExemptionReasonCode", row.exemptionCode),
            leaf("ram:RateApplicablePercent", row.ratePercent),
          ),
        ),
        invoice.allowances.map((allowance) =>
          el(
            "ram:SpecifiedTradeAllowanceCharge",
            null,
            el("ram:ChargeIndicator", null, leaf("udt:Indicator", "false")),
            money("ram:ActualAmount", allowance.amountCents),
            leaf("ram:ReasonCode", allowance.reasonCode),
            leaf("ram:Reason", allowance.reason),
            el(
              "ram:CategoryTradeTax",
              null,
              leaf("ram:TypeCode", "VAT"),
              leaf("ram:CategoryCode", allowance.category),
              leaf("ram:RateApplicablePercent", allowance.ratePercent),
            ),
          ),
        ),
        invoice.dueDate &&
          el(
            "ram:SpecifiedTradePaymentTerms",
            null,
            dateTime("ram:DueDateDateTime", invoice.dueDate),
          ),
        el(
          "ram:SpecifiedTradeSettlementHeaderMonetarySummation",
          null,
          money("ram:LineTotalAmount", totals.lineCents),
          totals.allowanceCents !== 0 &&
            money("ram:AllowanceTotalAmount", totals.allowanceCents),
          money("ram:TaxBasisTotalAmount", totals.taxExclusiveCents),
          money("ram:TaxTotalAmount", totals.taxCents, currency),
          invoice.taxCurrency &&
            totals.taxInTaxCurrencyCents !== null &&
            money(
              "ram:TaxTotalAmount",
              totals.taxInTaxCurrencyCents,
              invoice.taxCurrency,
            ),
          money("ram:GrandTotalAmount", totals.taxInclusiveCents),
          totals.prepaidCents !== 0 &&
            money("ram:TotalPrepaidAmount", totals.prepaidCents),
          money("ram:DuePayableAmount", totals.payableCents),
        ),
        invoice.precedingInvoice &&
          el(
            "ram:InvoiceReferencedDocument",
            null,
            leaf("ram:IssuerAssignedID", invoice.precedingInvoice.number),
            invoice.precedingInvoice.issueDate &&
              el(
                "ram:FormattedIssueDateTime",
                null,
                leaf(
                  "qdt:DateTimeString",
                  compactDate(invoice.precedingInvoice.issueDate),
                  {
                    format: "102",
                  },
                ),
              ),
          ),
      ),
    ),
  );
  return serializeXml(root);
}
