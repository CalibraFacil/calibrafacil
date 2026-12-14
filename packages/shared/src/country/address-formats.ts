import {
  findSubdivision,
  SUBDIVISIONS,
  subdivisionFromBrazilianState,
  subdivisionShort,
} from "./subdivisions";
import {
  SUPPORTED_COUNTRIES,
  type AddressFieldKey,
  type AddressFieldRule,
  type AddressFormat,
  type PostalAddress,
  type SupportedCountry,
} from "./types";

function fields(
  order: readonly AddressFieldKey[],
  required: readonly AddressFieldKey[] = [],
): AddressFieldRule[] {
  return order.map((key) => ({ key, required: required.includes(key) }));
}

function options(country: string) {
  return SUBDIVISIONS[country] ?? [];
}

const GB_POSTCODE =
  /^(?:GIR 0AA|(?:[A-PR-UWYZ][0-9]{1,2}|[A-PR-UWYZ][A-HK-Y][0-9]{1,2}|[A-PR-UWYZ][0-9][A-HJKSTUW]|[A-PR-UWYZ][A-HK-Y][0-9][ABEHMNPRV-Y]) [0-9][ABD-HJLNP-UW-Z]{2})$/;

export const ADDRESS_FORMATS: Record<SupportedCountry, AddressFormat> = {
  BR: {
    fields: fields([
      "postalCode",
      "street",
      "number",
      "complement",
      "locality",
      "city",
      "subdivision",
    ]),
    postalCode: {
      label: "CEP",
      pattern: /^\d{5}-?\d{3}$/,
      severity: "warn",
      example: "01310-100",
    },
    subdivision: { kind: "uf", required: false, options: options("BR") },
    locality: { kind: "bairro", required: false },
    cityCode: true,
    autofill: "viacep",
    source: "br.md §2",
  },
  MX: {
    fields: fields(
      [
        "street",
        "number",
        "unit",
        "locality",
        "city",
        "subdivision",
        "postalCode",
      ],
      ["street", "city", "subdivision", "postalCode"],
    ),
    postalCode: {
      label: "Código postal",
      pattern: /^\d{5}$/,
      severity: "warn",
      example: "06600",
    },
    subdivision: { kind: "state", required: true, options: options("MX") },
    locality: { kind: "colonia", required: false },
    cityCode: false,
    autofill: null,
    source: "mx.md §2",
  },
  CA: {
    fields: fields(
      ["unit", "number", "street", "city", "subdivision", "postalCode"],
      ["street", "city", "subdivision", "postalCode"],
    ),
    postalCode: {
      label: "Postal code",
      pattern:
        /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d$/,
      severity: "warn",
      example: "K1A 0B1",
    },
    subdivision: { kind: "province", required: true, options: options("CA") },
    locality: null,
    cityCode: false,
    autofill: null,
    source: "ca.md §2",
  },
  US: {
    fields: fields(
      ["street", "complement", "city", "subdivision", "postalCode"],
      ["street", "city", "subdivision", "postalCode"],
    ),
    postalCode: {
      label: "ZIP Code",
      pattern: /^\d{5}(-\d{4})?$/,
      severity: "warn",
      example: "62701-1234",
    },
    subdivision: { kind: "state", required: true, options: options("US") },
    locality: null,
    cityCode: false,
    autofill: null,
    source: "us.md §2",
  },
  FR: {
    fields: fields(
      ["street", "complement", "locality", "postalCode", "city"],
      ["street", "postalCode", "city"],
    ),
    postalCode: {
      label: "Code postal",
      pattern: /^(0[1-9]|[1-8]\d|9[0-8])\d{3}$/,
      severity: "warn",
      example: "69003",
    },
    subdivision: null,
    locality: { kind: "lieu_dit", required: false },
    cityCode: false,
    autofill: null,
    source: "fr.md §2",
  },
  GB: {
    fields: fields(
      ["street", "complement", "locality", "city", "subdivision", "postalCode"],
      ["street", "city", "postalCode"],
    ),
    postalCode: {
      label: "Postcode",
      pattern: GB_POSTCODE,
      severity: "warn",
      example: "SW1A 1AA",
    },
    subdivision: { kind: "nation", required: false, options: options("GB") },
    locality: null,
    cityCode: false,
    autofill: null,
    source: "gb.md §2",
  },
  DE: {
    fields: fields(
      ["street", "number", "postalCode", "city"],
      ["street", "number", "postalCode", "city"],
    ),
    postalCode: {
      label: "PLZ",
      pattern: /^\d{5}$/,
      severity: "warn",
      example: "38116",
    },
    subdivision: null,
    locality: null,
    cityCode: false,
    autofill: null,
    source: "de.md §2",
  },
  ES: {
    fields: fields(
      [
        "street",
        "number",
        "unit",
        "complement",
        "postalCode",
        "city",
        "subdivision",
      ],
      ["street", "postalCode", "city"],
    ),
    postalCode: {
      label: "Código postal",
      pattern: /^(0[1-9]|[1-4]\d|5[0-2])\d{3}$/,
      severity: "warn",
      example: "28014",
    },
    subdivision: { kind: "province", required: false, options: options("ES") },
    locality: null,
    cityCode: false,
    autofill: null,
    source: "es.md §2",
  },
  BE: {
    fields: fields(
      ["street", "number", "unit", "postalCode", "city"],
      ["street", "number", "postalCode", "city"],
    ),
    postalCode: {
      label: "Postcode",
      pattern: /^[1-9]\d{3}$/,
      severity: "warn",
      example: "9000",
    },
    subdivision: null,
    locality: null,
    cityCode: false,
    autofill: null,
    source: "be.md §2",
  },
  AT: {
    fields: fields(
      ["street", "number", "unit", "postalCode", "city"],
      ["street", "number", "postalCode", "city"],
    ),
    postalCode: {
      label: "PLZ",
      pattern: /^[1-9]\d{3}$/,
      severity: "warn",
      example: "4020",
    },
    subdivision: null,
    locality: null,
    cityCode: false,
    autofill: null,
    source: "at.md §2",
  },
  NL: {
    fields: fields(
      ["postalCode", "number", "unit", "street", "city"],
      ["postalCode", "number", "street", "city"],
    ),
    postalCode: {
      label: "Postcode",
      pattern: /^[1-9]\d{3}\s?(?!SA|SD|SS)[A-Z]{2}$/,
      severity: "warn",
      example: "8011 PK",
    },
    subdivision: null,
    locality: null,
    cityCode: false,
    autofill: "pdok",
    source: "nl.md §2",
  },
  IT: {
    fields: fields(
      ["street", "number", "locality", "postalCode", "city", "subdivision"],
      ["street", "postalCode", "city", "subdivision"],
    ),
    postalCode: {
      label: "CAP",
      pattern: /^\d{5}$/,
      severity: "warn",
      example: "20123",
    },
    subdivision: { kind: "province", required: true, options: options("IT") },
    locality: { kind: "frazione", required: false },
    cityCode: false,
    autofill: null,
    source: "it.md §2",
  },
  PT: {
    fields: fields(
      [
        "street",
        "number",
        "unit",
        "complement",
        "postalCode",
        "city",
        "subdivision",
      ],
      ["street", "postalCode", "city"],
    ),
    postalCode: {
      label: "Código postal",
      pattern: /^\d{4}-\d{3}$/,
      severity: "warn",
      example: "1100-053",
    },
    subdivision: { kind: "district", required: false, options: options("PT") },
    locality: null,
    cityCode: false,
    autofill: null,
    source: "pt.md §2",
  },
  IE: {
    fields: fields(
      ["street", "complement", "locality", "city", "subdivision", "postalCode"],
      ["street", "city"],
    ),
    postalCode: {
      label: "Eircode",
      pattern: /^(?:[ACDEFHKNPRTVWXY][0-9]{2}|D6W) ?[0-9ACDEFHKNPRTVWXY]{4}$/,
      severity: "warn",
      example: "A65 F4E2",
    },
    subdivision: { kind: "county", required: false, options: options("IE") },
    locality: { kind: "townland", required: false },
    cityCode: false,
    autofill: null,
    source: "ie.md §2",
  },
  PL: {
    fields: fields(
      ["street", "number", "unit", "postalCode", "city"],
      ["number", "postalCode", "city"],
    ),
    postalCode: {
      label: "Kod pocztowy",
      pattern: /^\d{2}-\d{3}$/,
      severity: "warn",
      example: "30-701",
    },
    subdivision: null,
    locality: null,
    cityCode: false,
    autofill: null,
    source: "pl.md §2",
  },
};

export const GENERIC_ADDRESS_FORMAT: AddressFormat = {
  fields: fields([
    "street",
    "number",
    "complement",
    "city",
    "subdivision",
    "postalCode",
  ]),
  postalCode: {
    label: "Postal code",
    pattern: null,
    severity: "warn",
    example: null,
  },
  subdivision: { kind: "state", required: false, options: [] },
  locality: null,
  cityCode: false,
  autofill: null,
  source: "SPEC §1.3 (generic format for countries without a profile)",
};

function supportedCountry(
  country: string | null | undefined,
): SupportedCountry | null {
  const code = (country ?? "").trim().toUpperCase();
  return SUPPORTED_COUNTRIES.find((candidate) => candidate === code) ?? null;
}

export function getAddressFormat(
  country: string | null | undefined,
): AddressFormat {
  const supported = supportedCountry(country);
  return supported ? ADDRESS_FORMATS[supported] : GENERIC_ADDRESS_FORMAT;
}

function squeeze(value: string): string {
  return value.replace(/[\s-]/g, "");
}

const POSTAL_NORMALIZERS: Partial<
  Record<SupportedCountry, (input: string) => string | null>
> = {
  BR: (input) => {
    const digits = input.replace(/[\s.-]/g, "");
    return /^\d{8}$/.test(digits)
      ? `${digits.slice(0, 5)}-${digits.slice(5)}`
      : null;
  },
  CA: (input) => {
    const compact = squeeze(input);
    return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(compact)
      ? `${compact.slice(0, 3)} ${compact.slice(3)}`
      : null;
  },
  US: (input) => {
    const compact = squeeze(input);
    if (/^\d{5}$/.test(compact)) return compact;
    return /^\d{9}$/.test(compact)
      ? `${compact.slice(0, 5)}-${compact.slice(5)}`
      : null;
  },
  NL: (input) => {
    const compact = squeeze(input);
    return /^\d{4}[A-Z]{2}$/.test(compact)
      ? `${compact.slice(0, 4)} ${compact.slice(4)}`
      : null;
  },
  GB: (input) => {
    const compact = squeeze(input);
    return /^[A-Z0-9]{5,7}$/.test(compact)
      ? `${compact.slice(0, -3)} ${compact.slice(-3)}`
      : null;
  },
  IE: (input) => {
    const compact = squeeze(input);
    return /^[A-Z0-9]{7}$/.test(compact)
      ? `${compact.slice(0, 3)} ${compact.slice(3)}`
      : null;
  },
  PL: (input) => {
    const compact = squeeze(input);
    return /^\d{5}$/.test(compact)
      ? `${compact.slice(0, 2)}-${compact.slice(2)}`
      : null;
  },
  PT: (input) => {
    const compact = squeeze(input);
    return /^\d{7}$/.test(compact)
      ? `${compact.slice(0, 4)}-${compact.slice(4)}`
      : null;
  },
};

const DIGIT_POSTAL_LENGTHS: Partial<Record<SupportedCountry, number>> = {
  MX: 5,
  FR: 5,
  DE: 5,
  ES: 5,
  IT: 5,
  BE: 4,
  AT: 4,
};

export function normalizePostalCode(
  country: string | null | undefined,
  raw: string | null | undefined,
): string {
  const input = (raw ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  const supported = supportedCountry(country);
  if (!supported || !input) return input;
  const normalizer = POSTAL_NORMALIZERS[supported];
  if (normalizer) return normalizer(input) ?? input;
  const length = DIGIT_POSTAL_LENGTHS[supported];
  const digits = input.replace(/\s/g, "");
  if (length && digits.length === length && /^\d+$/.test(digits)) {
    return digits;
  }
  return input;
}

export function checkPostalCode(
  country: string | null | undefined,
  raw: string | null | undefined,
): { normalized: string; ok: boolean; blocking: boolean } {
  const normalized = normalizePostalCode(country, raw);
  const format = getAddressFormat(country).postalCode;
  const ok = !normalized || !format.pattern || format.pattern.test(normalized);
  return {
    normalized,
    ok,
    blocking: !ok && format.severity === "block",
  };
}

export type LegacyAddress = {
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighbourhood?: string;
  city?: string;
  state?: string;
};

export type LegacyAddressInput = {
  [Key in keyof LegacyAddress]?: string | null;
};

function clean(value: string | null | undefined): string | undefined {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : undefined;
}

function compactRecord<T extends Record<string, string | undefined>>(
  record: T,
): { [Key in keyof T]?: string } {
  const result: { [Key in keyof T]?: string } = {};
  for (const key of Object.keys(record)) {
    const value = record[key];
    if (value !== undefined) {
      Object.assign(result, { [key]: value });
    }
  }
  return result;
}

export function postalAddressFromLegacy(
  address: LegacyAddressInput | null | undefined,
  country: string | null,
): PostalAddress {
  const code = clean(country)?.toUpperCase();
  const source = address ?? {};
  const subdivision =
    code === "BR"
      ? (subdivisionFromBrazilianState(source.state) ?? undefined)
      : undefined;
  const result: PostalAddress = compactRecord({
    street: clean(source.street),
    number: clean(source.number),
    complement: clean(source.complement),
    locality: clean(source.neighbourhood),
    city: clean(source.city),
    subdivision,
    postalCode: clean(source.cep),
  });
  return code ? { country: code, ...result } : result;
}

export function legacyAddressFromPostal(postal: PostalAddress): LegacyAddress {
  const subdivision = clean(postal.subdivision);
  return compactRecord({
    cep: clean(postal.postalCode),
    street: clean(postal.street),
    number: clean(postal.number),
    complement: clean(postal.complement),
    neighbourhood: clean(postal.locality),
    city: clean(postal.city),
    state: subdivision ? subdivisionShort(subdivision) : undefined,
  });
}

function join(parts: readonly (string | undefined)[], separator = " "): string {
  return parts
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(separator);
}

const BELGIAN_BOX_WORD: Record<"nl" | "fr" | "de", string> = {
  nl: "bus",
  fr: "bte",
  de: "box",
};

function subdivisionLabel(postal: PostalAddress): string | undefined {
  const value = clean(postal.subdivision);
  if (!value) return undefined;
  return subdivisionShort(value);
}

function subdivisionName(postal: PostalAddress): string | undefined {
  const value = clean(postal.subdivision);
  if (!value) return undefined;
  return findSubdivision(postal.country, value)?.name ?? value;
}

function linesFor(postal: PostalAddress): (string | undefined)[] {
  const country = supportedCountry(postal.country);
  const { street, number, unit, complement, locality, city, postalCode } =
    postal;
  const region = subdivisionLabel(postal);
  switch (country) {
    case "BR":
    case null:
      return [
        join([street, number], ", "),
        join([unit, complement], ", "),
        locality,
        join([city, region], " - "),
        postalCode,
      ];
    case "MX":
      return [
        join([street, number, unit ? `Int. ${unit}` : undefined]),
        complement,
        locality,
        join([join([postalCode, city]), region], ", "),
      ];
    case "US":
      return [
        join([number, street]),
        join([unit, complement], ", "),
        join([join([city, region], ", "), postalCode], " "),
      ];
    case "CA":
      return [
        join([unit ? `${unit}-${number ?? ""}` : number, street]),
        complement,
        join([city, region, postalCode]),
      ];
    case "FR":
      return [
        join([number, street]),
        join([unit, complement], ", "),
        locality,
        join([postalCode, city]),
      ];
    case "GB":
      return [
        join([number, street]),
        join([unit, complement], ", "),
        locality,
        city,
        postalCode,
      ];
    case "IE":
      return [
        join([number, street]),
        join([unit, complement], ", "),
        locality,
        city,
        subdivisionName(postal),
        postalCode,
      ];
    case "BE":
      return [
        join([
          street,
          number,
          unit
            ? `${BELGIAN_BOX_WORD[postal.addressLanguage ?? "nl"]} ${unit}`
            : undefined,
        ]),
        complement,
        join([postalCode, city]),
      ];
    case "AT":
    case "PL":
      return [
        join([street, unit ? `${number ?? ""}/${unit}` : number]),
        complement,
        join([postalCode, city]),
      ];
    case "IT":
      return [
        join([street, number], ", "),
        join([unit, complement], ", "),
        locality,
        join([postalCode, city, region]),
      ];
    case "DE":
    case "NL":
    case "ES":
    case "PT":
      return [
        join([join([street, number]), unit], ", "),
        complement,
        locality,
        join([postalCode, city]),
      ];
  }
}

function genericLines(postal: PostalAddress): (string | undefined)[] {
  return [
    join([postal.street, postal.number], " "),
    join([postal.unit, postal.complement], ", "),
    postal.locality,
    join([postal.postalCode, postal.city]),
    subdivisionLabel(postal),
  ];
}

export function formatPostalAddressLines(postal: PostalAddress): string[] {
  const known = supportedCountry(postal.country) !== null || !postal.country;
  const lines = known ? linesFor(postal) : genericLines(postal);
  return lines
    .map((line) => (line ?? "").trim())
    .filter((line) => line.length > 0);
}
