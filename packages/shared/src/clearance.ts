export type CatalogEntry = { code: string; name: string };

export const CFDI_TAX_REGIMES: readonly CatalogEntry[] = [
  { code: "601", name: "General de Ley Personas Morales" },
  { code: "603", name: "Personas Morales con Fines no Lucrativos" },
  { code: "605", name: "Sueldos y Salarios e Ingresos Asimilados a Salarios" },
  { code: "606", name: "Arrendamiento" },
  { code: "607", name: "Régimen de Enajenación o Adquisición de Bienes" },
  { code: "608", name: "Demás ingresos" },
  { code: "609", name: "Consolidación" },
  {
    code: "610",
    name: "Residentes en el Extranjero sin Establecimiento Permanente en México",
  },
  { code: "611", name: "Ingresos por Dividendos (socios y accionistas)" },
  {
    code: "612",
    name: "Personas Físicas con Actividades Empresariales y Profesionales",
  },
  { code: "614", name: "Ingresos por intereses" },
  { code: "615", name: "Régimen de los ingresos por obtención de premios" },
  { code: "616", name: "Sin obligaciones fiscales" },
  {
    code: "620",
    name: "Sociedades Cooperativas de Producción que optan por diferir sus ingresos",
  },
  { code: "621", name: "Incorporación Fiscal" },
  {
    code: "622",
    name: "Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras",
  },
  { code: "623", name: "Opcional para Grupos de Sociedades" },
  { code: "624", name: "Coordinados" },
  {
    code: "625",
    name: "Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas",
  },
  { code: "626", name: "Régimen Simplificado de Confianza" },
  { code: "628", name: "Hidrocarburos" },
  {
    code: "629",
    name: "De los Regímenes Fiscales Preferentes y de las Empresas Multinacionales",
  },
  { code: "630", name: "Enajenación de acciones en bolsa de valores" },
];

export const CFDI_USES: readonly CatalogEntry[] = [
  { code: "G01", name: "Adquisición de mercancías" },
  { code: "G02", name: "Devoluciones, descuentos o bonificaciones" },
  { code: "G03", name: "Gastos en general" },
  { code: "I01", name: "Construcciones" },
  { code: "I02", name: "Mobiliario y equipo de oficina por inversiones" },
  { code: "I03", name: "Equipo de transporte" },
  { code: "I04", name: "Equipo de computo y accesorios" },
  { code: "I05", name: "Dados, troqueles, moldes, matrices y herramental" },
  { code: "I06", name: "Comunicaciones telefónicas" },
  { code: "I07", name: "Comunicaciones satelitales" },
  { code: "I08", name: "Otra maquinaria y equipo" },
  { code: "S01", name: "Sin efectos fiscales" },
];

export const CFDI_PAYMENT_FORMS: readonly CatalogEntry[] = [
  { code: "01", name: "Efectivo" },
  { code: "02", name: "Cheque nominativo" },
  { code: "03", name: "Transferencia electrónica de fondos" },
  { code: "04", name: "Tarjeta de crédito" },
  { code: "05", name: "Monedero electrónico" },
  { code: "06", name: "Dinero electrónico" },
  { code: "08", name: "Vales de despensa" },
  { code: "12", name: "Dación en pago" },
  { code: "13", name: "Pago por subrogación" },
  { code: "14", name: "Pago por consignación" },
  { code: "15", name: "Condonación" },
  { code: "17", name: "Compensación" },
  { code: "23", name: "Novación" },
  { code: "24", name: "Confusión" },
  { code: "25", name: "Remisión de deuda" },
  { code: "26", name: "Prescripción o caducidad" },
  { code: "27", name: "A satisfacción del acreedor" },
  { code: "28", name: "Tarjeta de débito" },
  { code: "29", name: "Tarjeta de servicios" },
  { code: "30", name: "Aplicación de anticipos" },
  { code: "31", name: "Intermediario pagos" },
  { code: "99", name: "Por definir" },
];

export const CFDI_PAYMENT_METHODS = ["PUE", "PPD"] as const;
export type CfdiPaymentMethod = (typeof CFDI_PAYMENT_METHODS)[number];

export const CFDI_PAYMENT_METHOD_NAMES: Readonly<
  Record<CfdiPaymentMethod, string>
> = {
  PUE: "Pago en una sola exhibición",
  PPD: "Pago en parcialidades o diferido",
};

export const CFDI_CANCELLATION_REASONS = ["01", "02", "03", "04"] as const;
export type CfdiCancellationReason = (typeof CFDI_CANCELLATION_REASONS)[number];

export const CFDI_CANCELLATION_REASON_NAMES: Readonly<
  Record<CfdiCancellationReason, string>
> = {
  "01": "Comprobante emitido con errores con relación",
  "02": "Comprobante emitido con errores sin relación",
  "03": "No se llevó a cabo la operación",
  "04": "Operación nominativa relacionada en una factura global",
};

export const CFDI_GENERIC_RFC_NATIONAL = "XAXX010101000";
export const CFDI_GENERIC_RFC_FOREIGN = "XEXX010101000";

export type CfdiSendOptions = {
  kind: "cfdi";
  receiverTaxRegime: string;
  use: string;
  paymentMethod: CfdiPaymentMethod;
  paymentForm: string;
};

export type ClearanceSendOptions = CfdiSendOptions;

function inCatalog(catalog: readonly CatalogEntry[], code: string): boolean {
  return catalog.some((entry) => entry.code === code);
}

export function isCfdiTaxRegime(code: string): boolean {
  return inCatalog(CFDI_TAX_REGIMES, code);
}

export function isCfdiUse(code: string): boolean {
  return inCatalog(CFDI_USES, code);
}

export function isCfdiPaymentForm(code: string): boolean {
  return inCatalog(CFDI_PAYMENT_FORMS, code);
}

export function isCfdiPaymentMethod(value: string): value is CfdiPaymentMethod {
  return CFDI_PAYMENT_METHODS.some((method) => method === value);
}

export function isCfdiCancellationReason(
  value: string,
): value is CfdiCancellationReason {
  return CFDI_CANCELLATION_REASONS.some((reason) => reason === value);
}

export const CFDI_UUID_PATTERN =
  /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/;

export type CfdiOptionsProblem =
  | "receiver_regime"
  | "use"
  | "payment_method"
  | "payment_form"
  | "ppd_form";

export function cfdiOptionsProblems(
  options: CfdiSendOptions,
  kind: "invoice" | "credit_note" | "payment",
): CfdiOptionsProblem[] {
  const problems: CfdiOptionsProblem[] = [];
  if (!isCfdiTaxRegime(options.receiverTaxRegime)) {
    problems.push("receiver_regime");
  }
  if (kind !== "payment" && !isCfdiUse(options.use)) problems.push("use");
  if (!isCfdiPaymentMethod(options.paymentMethod)) {
    problems.push("payment_method");
  }
  if (!isCfdiPaymentForm(options.paymentForm)) problems.push("payment_form");
  if (
    kind !== "payment" &&
    options.paymentMethod === "PPD" &&
    options.paymentForm !== "99"
  ) {
    problems.push("ppd_form");
  }
  if (
    kind !== "payment" &&
    options.paymentMethod === "PUE" &&
    options.paymentForm === "99"
  ) {
    problems.push("payment_form");
  }
  return problems;
}

export function sha256Base64Url(base64: string): string {
  let end = base64.length;
  while (end > 0 && base64[end - 1] === "=") end -= 1;
  return base64.slice(0, end).replaceAll("+", "-").replaceAll("/", "_");
}

function crc8(text: string): number {
  let crc = 0;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc;
}

const KSEF_NUMBER_PATTERN = /^\d{10}-\d{8}-[0-9A-F]{12}-[0-9A-F]{2}$/;

export function isKsefNumber(value: string): boolean {
  if (value.length !== 35 || !KSEF_NUMBER_PATTERN.test(value)) return false;
  const data = value.slice(0, 32);
  const checksum = value.slice(33);
  return crc8(data).toString(16).toUpperCase().padStart(2, "0") === checksum;
}

export const KSEF_QR_HOSTS = {
  sandbox: "https://qr-demo.ksef.mf.gov.pl",
  production: "https://qr.ksef.mf.gov.pl",
} as const;

export function ksefVerificationUrl(input: {
  environment: keyof typeof KSEF_QR_HOSTS;
  sellerNip: string;
  issueDate: string;
  sha256Base64: string;
}): string {
  const [year, month, day] = input.issueDate.slice(0, 10).split("-");
  return `${KSEF_QR_HOSTS[input.environment]}/invoice/${input.sellerNip}/${day}-${month}-${year}/${sha256Base64Url(input.sha256Base64)}`;
}

export const CFDI_VERIFICATION_URL =
  "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx";

export function cfdiTotalForQr(totalCents: number): string {
  const sign = totalCents < 0 ? "-" : "";
  const abs = Math.abs(totalCents);
  const units = Math.floor(abs / 100).toString();
  const cents = (abs % 100).toString().padStart(2, "0");
  return `${sign}${units}.${cents}`;
}

export function cfdiVerificationUrl(input: {
  uuid: string;
  issuerRfc: string;
  receiverRfc: string;
  totalCents: number;
  seal: string;
}): string {
  const params = [
    `id=${input.uuid.toUpperCase()}`,
    `re=${encodeURIComponent(input.issuerRfc)}`,
    `rr=${encodeURIComponent(input.receiverRfc)}`,
    `tt=${cfdiTotalForQr(input.totalCents)}`,
    `fe=${encodeURIComponent(input.seal.slice(-8))}`,
  ];
  return `${CFDI_VERIFICATION_URL}?${params.join("&")}`;
}
