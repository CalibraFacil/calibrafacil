export const DEFAULT_LAB_CURRENCY = "BRL";

export const LAB_CURRENCY_OPTIONS = [
  "BRL",
  "USD",
  "CAD",
  "EUR",
  "GBP",
  "MXN",
  "ARS",
  "CLP",
  "COP",
] as const;

export const ERP_SUPPORTED_CURRENCIES: readonly string[] = ["BRL"];

const ISO_CODE = /^[A-Z]{3}$/;

let knownCodes: ReadonlySet<string> | null = null;

function supportedCodes(): ReadonlySet<string> {
  if (knownCodes) return knownCodes;
  knownCodes = new Set<string>([
    ...LAB_CURRENCY_OPTIONS,
    ...Intl.supportedValuesOf("currency"),
  ]);
  return knownCodes;
}

export function isIsoCurrencyCode(code: string): boolean {
  return ISO_CODE.test(code) && supportedCodes().has(code);
}

export function isErpSupportedCurrency(currency: string): boolean {
  return ERP_SUPPORTED_CURRENCIES.includes(currency);
}

export function erpCurrencyRefusal(
  provider: string,
  currency: string | null,
  sendsCurrency = false,
): string | null {
  if (currency === null || sendsCurrency || isErpSupportedCurrency(currency)) {
    return null;
  }
  return `${provider} recebe valores em reais (BRL), e este registro está em ${currency}. Ele não foi enviado: os valores nunca são convertidos.`;
}

export function mappingSendsCurrency(
  fields: readonly {
    enabled: boolean;
    valueMode: string;
    sourceField: string | null;
    destinationField: string;
  }[],
): boolean {
  return fields.some(
    (field) =>
      field.enabled &&
      field.valueMode === "source" &&
      field.sourceField === "currency" &&
      field.destinationField.trim() !== "",
  );
}
