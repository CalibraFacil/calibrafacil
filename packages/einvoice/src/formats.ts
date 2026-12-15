export const EINVOICE_FORMATS = [
  "xrechnung-ubl",
  "xrechnung-cii",
  "factur-x",
  "en16931-cii",
  "en16931-ubl",
  "peppol-bis",
] as const;

export type EInvoiceFormat = (typeof EINVOICE_FORMATS)[number];

export type EInvoiceSyntax = "ubl" | "cii";

export type EInvoiceFormatSpec = {
  format: EInvoiceFormat;
  syntax: EInvoiceSyntax;
  hybridPdf: boolean;
  specificationId: string;
  businessProcessId: string | null;
  allowEmailEndpoint: boolean;
  electronicAddresses: boolean;
  singleNote: boolean;
  rules: "en16931" | "xrechnung" | "peppol";
};

export const PEPPOL_BUSINESS_PROCESS =
  "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";

export const EN16931_SPECIFICATION = "urn:cen.eu:en16931:2017";

export const XRECHNUNG_SPECIFICATION =
  "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";

export const PEPPOL_SPECIFICATION =
  "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0";

export const EINVOICE_FORMAT_SPECS: Readonly<
  Record<EInvoiceFormat, EInvoiceFormatSpec>
> = {
  "xrechnung-ubl": {
    format: "xrechnung-ubl",
    syntax: "ubl",
    hybridPdf: false,
    specificationId: XRECHNUNG_SPECIFICATION,
    businessProcessId: PEPPOL_BUSINESS_PROCESS,
    allowEmailEndpoint: true,
    electronicAddresses: true,
    singleNote: false,
    rules: "xrechnung",
  },
  "xrechnung-cii": {
    format: "xrechnung-cii",
    syntax: "cii",
    hybridPdf: false,
    specificationId: XRECHNUNG_SPECIFICATION,
    businessProcessId: PEPPOL_BUSINESS_PROCESS,
    allowEmailEndpoint: true,
    electronicAddresses: true,
    singleNote: false,
    rules: "xrechnung",
  },
  "factur-x": {
    format: "factur-x",
    syntax: "cii",
    hybridPdf: true,
    specificationId: EN16931_SPECIFICATION,
    businessProcessId: null,
    allowEmailEndpoint: true,
    electronicAddresses: false,
    singleNote: false,
    rules: "en16931",
  },
  "en16931-cii": {
    format: "en16931-cii",
    syntax: "cii",
    hybridPdf: false,
    specificationId: EN16931_SPECIFICATION,
    businessProcessId: null,
    allowEmailEndpoint: true,
    electronicAddresses: false,
    singleNote: false,
    rules: "en16931",
  },
  "en16931-ubl": {
    format: "en16931-ubl",
    syntax: "ubl",
    hybridPdf: false,
    specificationId: EN16931_SPECIFICATION,
    businessProcessId: null,
    allowEmailEndpoint: true,
    electronicAddresses: false,
    singleNote: false,
    rules: "en16931",
  },
  "peppol-bis": {
    format: "peppol-bis",
    syntax: "ubl",
    hybridPdf: false,
    specificationId: PEPPOL_SPECIFICATION,
    businessProcessId: PEPPOL_BUSINESS_PROCESS,
    allowEmailEndpoint: false,
    electronicAddresses: true,
    singleNote: true,
    rules: "peppol",
  },
};

export const EU_MEMBER_STATES = [
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FR",
  "GR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
] as const;

const COUNTRY_FORMATS: Readonly<Record<string, readonly EInvoiceFormat[]>> = {
  DE: ["xrechnung-ubl", "xrechnung-cii", "factur-x", "peppol-bis"],
  FR: ["factur-x", "en16931-cii", "en16931-ubl"],
};

export function isEuMemberState(country: string | null | undefined): boolean {
  return EU_MEMBER_STATES.some((member) => member === country);
}

export function einvoiceFormatsForCountry(
  country: string | null | undefined,
): readonly EInvoiceFormat[] {
  if (!country) return [];
  const specific = COUNTRY_FORMATS[country];
  if (specific) return specific;
  if (isEuMemberState(country) || country === "GB") return ["peppol-bis"];
  return [];
}

export function isEInvoiceFormat(value: unknown): value is EInvoiceFormat {
  return EINVOICE_FORMATS.some((format) => format === value);
}

export function einvoiceFileName(
  format: EInvoiceFormat,
  documentNumber: string,
): string {
  const safe = documentNumber.replace(/[^A-Za-z0-9._-]/g, "_") || "invoice";
  if (format === "factur-x") return `${safe}.factur-x.pdf`;
  return `${safe}.${format}.xml`;
}

export function einvoiceMimeType(format: EInvoiceFormat): string {
  return EINVOICE_FORMAT_SPECS[format].hybridPdf
    ? "application/pdf"
    : "application/xml";
}
