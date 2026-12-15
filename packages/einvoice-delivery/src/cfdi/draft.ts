import type {
  EInvoiceSource,
  EInvoiceSourceTax,
} from "@calibra-facil/einvoice";
import { getLabClock } from "@calibra-facil/shared/calendar-date";
import {
  CFDI_GENERIC_RFC_FOREIGN,
  type CfdiSendOptions,
} from "@calibra-facil/shared/clearance";
import type { SwSapienConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import type { BillingPartySnapshot } from "@calibra-facil/shared/tax";
import type { CfdiSigner } from "../types";
import {
  cadenaOriginal,
  cfdiXml,
  type CfdiConcept,
  type CfdiDraft,
  type CfdiRelatedDocument,
  type CfdiTransfer,
} from "./model";

export type CfdiProblem =
  | "issuer_rfc_missing"
  | "receiver_rfc_missing"
  | "receiver_postal_code"
  | "receiver_country"
  | "currency_not_supported"
  | "unsupported_tax"
  | "original_missing"
  | "no_lines";

export type CfdiDraftResult =
  | { ok: true; draft: CfdiDraft }
  | { ok: false; problems: CfdiProblem[] };

const ALPHA3: Readonly<Record<string, string>> = {
  US: "USA",
  CA: "CAN",
  BR: "BRA",
  DE: "DEU",
  FR: "FRA",
  ES: "ESP",
  GB: "GBR",
  IE: "IRL",
  IT: "ITA",
  NL: "NLD",
  BE: "BEL",
  AT: "AUT",
  PT: "PRT",
  PL: "POL",
  CH: "CHE",
  CN: "CHN",
  JP: "JPN",
  KR: "KOR",
  IN: "IND",
  CO: "COL",
  CL: "CHL",
  AR: "ARG",
  PE: "PER",
  GT: "GTM",
  CR: "CRI",
  PA: "PAN",
};

function rfcOf(party: BillingPartySnapshot): string | null {
  const found = party.identifiers.find(
    (entry) => entry.scheme === "MX_RFC" && entry.value.trim() !== "",
  );
  return found ? found.value.replace(/[\s-]/g, "").toUpperCase() : null;
}

function legalName(party: BillingPartySnapshot): string {
  return (party.legalName ?? party.name).trim().slice(0, 254);
}

function rate(percent: string): string {
  return (Number(percent) / 100).toFixed(6);
}

function transfer(tax: EInvoiceSourceTax): CfdiTransfer | "none" | null {
  if (tax.taxType !== "IVA" && tax.taxType !== "VAT") return null;
  switch (tax.category) {
    case "standard": {
      const percent = Number(tax.ratePercent);
      if (percent !== 16 && percent !== 8) return null;
      return {
        baseCents: tax.baseCents,
        tax: "002",
        factor: "Tasa",
        rate: rate(tax.ratePercent),
        amountCents: tax.taxCents,
      };
    }
    case "zero_rated":
      return {
        baseCents: tax.baseCents,
        tax: "002",
        factor: "Tasa",
        rate: "0.000000",
        amountCents: 0,
      };
    case "exempt":
      return {
        baseCents: tax.baseCents,
        tax: "002",
        factor: "Exento",
        rate: null,
        amountCents: null,
      };
    case "outside_scope":
      return "none";
    case "reverse_charge":
      return null;
  }
}

function quantity(value: number): string {
  return value.toFixed(6).replace(/\.?0+$/, "");
}

function concepts(
  source: EInvoiceSource,
  config: SwSapienConnectionConfig,
): CfdiConcept[] | null {
  const out: CfdiConcept[] = [];
  for (const item of source.items) {
    const transfers: CfdiTransfer[] = [];
    let outside = false;
    for (const tax of item.taxes) {
      const mapped = transfer(tax);
      if (mapped === null) return null;
      if (mapped === "none") outside = true;
      else transfers.push(mapped);
    }
    const net = item.taxes[0]?.baseCents ?? item.totalCents;
    const discount = item.totalCents - net;
    const exact = item.quantity * item.unitPriceCents === item.totalCents;
    out.push({
      productCode: config.productCode,
      quantity: exact ? quantity(item.quantity) : "1",
      unitCode: config.unitCode,
      description: item.description.trim().slice(0, 1000) || "Servicio",
      unitValueCents: exact ? item.unitPriceCents : item.totalCents,
      amountCents: item.totalCents,
      discountCents: discount > 0 ? discount : null,
      taxObject: outside || transfers.length === 0 ? "01" : "02",
      transfers: outside ? [] : transfers,
    });
  }
  return out;
}

type Receiver = CfdiDraft["receiver"];

function receiver(
  buyer: BillingPartySnapshot,
  options: CfdiSendOptions,
  expeditionPostalCode: string,
): Receiver | CfdiProblem {
  const country = (buyer.country ?? "MX").toUpperCase();
  if (country !== "MX") {
    const alpha3 = ALPHA3[country];
    if (!alpha3) return "receiver_country";
    const taxId =
      buyer.identifiers.find((entry) => entry.value.trim() !== "")?.value ??
      null;
    return {
      rfc: CFDI_GENERIC_RFC_FOREIGN,
      name: legalName(buyer),
      postalCode: expeditionPostalCode,
      foreignResidence: alpha3,
      foreignTaxId: taxId ? taxId.replace(/\s/g, "").slice(0, 40) : null,
      regime: "616",
      use: "S01",
    };
  }
  const rfc = rfcOf(buyer);
  if (!rfc) return "receiver_rfc_missing";
  const postalCode = (buyer.address.postalCode ?? "").replace(/\D/g, "");
  if (postalCode.length !== 5) return "receiver_postal_code";
  return {
    rfc,
    name: legalName(buyer),
    postalCode,
    foreignResidence: null,
    foreignTaxId: null,
    regime: options.receiverTaxRegime,
    use: options.use,
  };
}

function issuer(
  source: EInvoiceSource,
  config: SwSapienConnectionConfig,
): CfdiDraft["issuer"] {
  return {
    rfc: config.rfc.toUpperCase(),
    name: config.issuerName.trim() || legalName(source.seller),
    regime: config.taxRegime,
  };
}

export function buildCfdiDraft(input: {
  source: EInvoiceSource;
  config: SwSapienConnectionConfig;
  options: CfdiSendOptions;
  originalUuid: string | null;
}): CfdiDraftResult {
  const { source, config, options } = input;
  const problems: CfdiProblem[] = [];
  if (!config.rfc) problems.push("issuer_rfc_missing");
  if (source.currency !== "MXN") problems.push("currency_not_supported");
  if (source.items.length === 0) problems.push("no_lines");
  const lines = concepts(source, config);
  if (!lines) problems.push("unsupported_tax");
  const party = receiver(source.buyer, options, config.expeditionPostalCode);
  if (typeof party === "string") problems.push(party);
  const credit = source.kind === "credit_note";
  if (credit && !input.originalUuid) problems.push("original_missing");
  if (problems.length > 0 || !lines || typeof party === "string") {
    return { ok: false, problems };
  }
  const subtotal = lines.reduce((sum, line) => sum + line.amountCents, 0);
  const discount = lines.reduce(
    (sum, line) => sum + (line.discountCents ?? 0),
    0,
  );
  return {
    ok: true,
    draft: {
      kind: credit ? "E" : "I",
      series: config.series,
      folio: source.number.slice(0, 40),
      paymentForm: options.paymentForm,
      paymentMethod: credit ? "PUE" : options.paymentMethod,
      subtotalCents: subtotal,
      discountCents: discount > 0 ? discount : null,
      currency: "MXN",
      totalCents: source.totalCents,
      exportation: "01",
      expeditionPostalCode: config.expeditionPostalCode,
      related:
        credit && input.originalUuid
          ? { type: "01", uuids: [input.originalUuid.toUpperCase()] }
          : null,
      issuer: issuer(source, config),
      receiver: party,
      concepts: lines,
      payment: null,
    },
  };
}

function proportion(total: number, part: number, whole: number): number {
  if (whole === 0) return 0;
  return Math.round((total * part) / whole);
}

export function buildPaymentDraft(input: {
  invoice: EInvoiceSource;
  config: SwSapienConnectionConfig;
  options: CfdiSendOptions;
  invoiceUuid: string;
  number: string;
  paidAt: string;
  paymentForm: string;
  paidCents: number;
  previousBalanceCents: number;
  installment: number;
}): CfdiDraftResult {
  const { invoice, config } = input;
  const problems: CfdiProblem[] = [];
  if (invoice.currency !== "MXN") problems.push("currency_not_supported");
  const lines = concepts(invoice, config);
  if (!lines) problems.push("unsupported_tax");
  const party = receiver(
    invoice.buyer,
    input.options,
    config.expeditionPostalCode,
  );
  if (typeof party === "string") problems.push(party);
  if (problems.length > 0 || !lines || typeof party === "string") {
    return { ok: false, problems };
  }
  const groups = new Map<string, CfdiTransfer>();
  for (const line of lines) {
    for (const entry of line.transfers) {
      const key = `${entry.factor}|${entry.rate ?? ""}`;
      const current = groups.get(key);
      if (current) {
        current.baseCents += entry.baseCents;
        current.amountCents =
          current.amountCents === null || entry.amountCents === null
            ? null
            : current.amountCents + entry.amountCents;
      } else {
        groups.set(key, { ...entry });
      }
    }
  }
  const transfers = [...groups.values()].map((group) => ({
    ...group,
    baseCents: proportion(input.paidCents, group.baseCents, invoice.totalCents),
    amountCents:
      group.amountCents === null
        ? null
        : proportion(input.paidCents, group.amountCents, invoice.totalCents),
  }));
  const document: CfdiRelatedDocument = {
    uuid: input.invoiceUuid.toUpperCase(),
    currency: "MXN",
    installment: input.installment,
    previousBalanceCents: input.previousBalanceCents,
    paidCents: input.paidCents,
    remainingCents: input.previousBalanceCents - input.paidCents,
    taxObject: transfers.length > 0 ? "02" : "01",
    transfers,
  };
  return {
    ok: true,
    draft: {
      kind: "P",
      series: config.series,
      folio: input.number.slice(0, 40),
      paymentForm: null,
      paymentMethod: null,
      subtotalCents: 0,
      discountCents: null,
      currency: "XXX",
      totalCents: 0,
      exportation: "01",
      expeditionPostalCode: config.expeditionPostalCode,
      related: null,
      issuer: issuer(invoice, config),
      receiver: { ...party, use: "CP01" },
      concepts: [
        {
          productCode: "84111506",
          quantity: "1",
          unitCode: "ACT",
          description: "Pago",
          unitValueCents: 0,
          amountCents: 0,
          discountCents: null,
          taxObject: "01",
          transfers: [],
        },
      ],
      payment: {
        date: input.paidAt,
        form: input.paymentForm,
        currency: "MXN",
        amountCents: input.paidCents,
        documents: [document],
      },
    },
  };
}

function two(value: number): string {
  return String(value).padStart(2, "0");
}

export function localTimestamp(date: Date, timeZone: string): string {
  const clock = getLabClock(date, timeZone);
  return `${String(clock.year).padStart(4, "0")}-${two(clock.month)}-${two(clock.day)}T${two(clock.hour)}:${two(clock.minute)}:${two(clock.second)}`;
}

export function zonedToUtc(local: string, timeZone: string): Date {
  const guess = new Date(`${local}Z`);
  const shown = localTimestamp(guess, timeZone);
  const offset = new Date(`${shown}Z`).getTime() - guess.getTime();
  return new Date(guess.getTime() - offset);
}

export type SignedCfdi = { xml: string; cadena: string; sello: string };

export function signCfdi(
  draft: CfdiDraft,
  signer: CfdiSigner,
  date: string,
): SignedCfdi {
  const seal = {
    date,
    certificateNumber: signer.certificateNumber,
    certificateBase64: signer.certificateBase64,
  };
  const cadena = cadenaOriginal(draft, seal);
  const sello = signer.sign(cadena);
  return { xml: cfdiXml(draft, seal, sello), cadena, sello };
}
