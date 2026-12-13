/**
 * The laboratory's currency: an ISO 4217 code, set once per laboratory
 * (Settings → Organização → Moeda) and stamped on every money record when it is
 * created. A record keeps the currency it was created in; amounts are never
 * converted. Formatting is `formatMoney` (format.ts), with the record's code.
 *
 * Amounts are integer hundredths of the currency's major unit (`*_cents`
 * columns) for every currency, including those Intl prints without decimals
 * (CLP, COP): "1.234" pesos is 123400.
 */

/** The currency of a laboratory that never chose one, and of every row written before the setting existed. */
export const DEFAULT_LAB_CURRENCY = "BRL";

/**
 * The currencies the settings select offers, in this order. The API accepts any
 * other ISO 4217 code the runtime knows ({@link isIsoCurrencyCode}).
 */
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

/**
 * The currencies the ERP connectors speak. Conta Azul and the generic ERP
 * connector book amounts in reais only: a document in another currency is
 * refused instead of being sent as if it were reais.
 */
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

/**
 * Whether `code` is an ISO 4217 currency code the runtime can format: three
 * upper-case letters that `Intl` lists ("CAD" yes; "cad", "XYZ", "R$" no).
 */
export function isIsoCurrencyCode(code: string): boolean {
  return ISO_CODE.test(code) && supportedCodes().has(code);
}

/** Whether the ERP connectors can book an amount in `currency`. */
export function isErpSupportedCurrency(currency: string): boolean {
  return ERP_SUPPORTED_CURRENCIES.includes(currency);
}

/**
 * Why `provider` refuses a record in `currency` (pt-BR, as the sync run and the
 * export queue show it), or null when it takes it. Conta Azul takes no currency
 * and books reais; the generic connector sends what its mapping names, so it
 * takes another currency only when `sendsCurrency` (its mapping sends the
 * record's `currency` field). Nothing is converted, ever.
 */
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

/**
 * Whether a generic-connector mapping sends the record's `currency` field (an
 * enabled rule reading the source field into a named destination).
 */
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
