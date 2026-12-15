import { strToU8, zipSync } from "fflate";
import type { DatevConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";

export const DATEV_COLUMNS = [
  "Umsatz (ohne Soll/Haben-Kz)",
  "Soll/Haben-Kennzeichen",
  "WKZ Umsatz",
  "Kurs",
  "Basis-Umsatz",
  "WKZ Basis-Umsatz",
  "Konto",
  "Gegenkonto (ohne BU-Schlüssel)",
  "BU-Schlüssel",
  "Belegdatum",
  "Belegfeld 1",
  "Belegfeld 2",
  "Skonto",
  "Buchungstext",
  "Postensperre",
  "Diverse Adressnummer",
  "Geschäftspartnerbank",
  "Sachverhalt",
  "Zinssperre",
  "Beleglink",
  "Beleginfo - Art 1",
  "Beleginfo - Inhalt 1",
  "Beleginfo - Art 2",
  "Beleginfo - Inhalt 2",
  "Beleginfo - Art 3",
  "Beleginfo - Inhalt 3",
  "Beleginfo - Art 4",
  "Beleginfo - Inhalt 4",
  "Beleginfo - Art 5",
  "Beleginfo - Inhalt 5",
  "Beleginfo - Art 6",
  "Beleginfo - Inhalt 6",
  "Beleginfo - Art 7",
  "Beleginfo - Inhalt 7",
  "Beleginfo - Art 8",
  "Beleginfo - Inhalt 8",
  "KOST1 - Kostenstelle",
  "KOST2 - Kostenstelle",
  "Kost-Menge",
  "EU-Land u. UStID (Bestimmung)",
  "EU-Steuersatz (Bestimmung)",
  "Abw. Versteuerungsart",
  "Sachverhalt L+L",
  "Funktionsergänzung L+L",
  "BU 49 Hauptfunktionstyp",
  "BU 49 Hauptfunktionsnummer",
  "BU 49 Funktionsergänzung",
  ...Array.from({ length: 20 }, (_, index) => [
    `Zusatzinformation - Art ${index + 1}`,
    `Zusatzinformation- Inhalt ${index + 1}`,
  ]).flat(),
  "Stück",
  "Gewicht",
  "Zahlweise",
  "Forderungsart",
  "Veranlagungsjahr",
  "Zugeordnete Fälligkeit",
  "Skontotyp",
  "Auftragsnummer",
  "Buchungstyp",
  "USt-Schlüssel (Anzahlungen)",
  "EU-Land (Anzahlungen)",
  "Sachverhalt L+L (Anzahlungen)",
  "EU-Steuersatz (Anzahlungen)",
  "Erlöskonto (Anzahlungen)",
  "Herkunft-Kz",
  "Buchungs GUID",
  "KOST-Datum",
  "SEPA-Mandatsreferenz",
  "Skontosperre",
  "Gesellschaftername",
  "Beteiligtennummer",
  "Identifikationsnummer",
  "Zeichnernummer",
  "Postensperre bis",
  "Bezeichnung SoBil-Sachverhalt",
  "Kennzeichen SoBil-Buchung",
  "Festschreibung",
  "Leistungsdatum",
  "Datum Zuord. Steuerperiode",
  "Fälligkeit",
  "Generalumkehr (GU)",
  "Steuersatz",
  "Land",
  "Abrechnungsreferenz",
  "BVV-Position",
  "EU-Land u. UStID (Ursprung)",
  "EU-Steuersatz (Ursprung)",
  "Abw. Skontokonto",
] as const;

const COLUMN = {
  amount: 0,
  debitCredit: 1,
  currency: 2,
  account: 6,
  contraAccount: 7,
  documentDate: 9,
  documentField1: 10,
  postingText: 13,
  euVatId: 39,
  fixation: 113,
  serviceDate: 114,
  dueDate: 116,
} as const;

export type DatevRevenueKind =
  | "domestic"
  | "reducedRate"
  | "reverseCharge"
  | "export"
  | "exempt";

export type DatevBookingLine = {
  documentNumber: string;
  kind: "invoice" | "credit_note";
  issueDate: string;
  deliveryDate: string | null;
  dueDate: string | null;
  customerName: string;
  customerVatId: string | null;
  revenue: DatevRevenueKind;
  grossCents: number;
};

export type DatevBatchInput = {
  config: DatevConnectionConfig;
  from: string;
  to: string;
  createdAt: Date;
  exportedBy: string;
  label: string;
  lines: readonly DatevBookingLine[];
};

const CP1252_EXTRAS: Readonly<Record<string, number>> = {
  "€": 0x80,
  "‚": 0x82,
  "„": 0x84,
  "…": 0x85,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "–": 0x96,
  "—": 0x97,
  "™": 0x99,
};

export function encodeWindows1252(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0x3f;
    const extra = CP1252_EXTRAS[char];
    if (extra !== undefined) bytes.push(extra);
    else if (code <= 0x7f || (code >= 0xa0 && code <= 0xff)) bytes.push(code);
    else bytes.push(0x3f);
  }
  return Uint8Array.from(bytes);
}

function transliterate(text: string): string {
  return text
    .replaceAll("€", "EUR")
    .replaceAll("…", "...")
    .replaceAll("–", "-")
    .replaceAll("—", "-")
    .replaceAll("„", '"')
    .replaceAll("“", '"')
    .replaceAll("”", '"')
    .replaceAll("‘", "'")
    .replaceAll("’", "'")
    .replace(/[\r\n\t]+/g, " ");
}

function textField(value: string | null, maxLength: number): string {
  if (value === null || value === "") return "";
  const clean = transliterate(value).slice(0, maxLength);
  return `"${clean.replaceAll('"', '""')}"`;
}

function ymd(date: string): { year: string; month: string; day: string } {
  const [year = "", month = "", day = ""] = date.split("-");
  return { year, month, day };
}

function ddmm(date: string): string {
  const parts = ymd(date);
  return `${parts.day}${parts.month}`;
}

function ddmmyyyy(date: string | null): string {
  if (!date) return "";
  const parts = ymd(date);
  return `${parts.day}${parts.month}${parts.year}`;
}

function compactDate(date: string): string {
  return date.replaceAll("-", "");
}

export function datevAmount(cents: number): string {
  const absolute = Math.abs(Math.round(cents));
  const whole = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, "0");
  return `${whole},${fraction}`;
}

function pad(value: number, size = 2): string {
  return String(value).padStart(size, "0");
}

function timestamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}${pad(date.getUTCMilliseconds(), 3)}`;
}

export function fiscalYearStart(config: DatevConnectionConfig, from: string) {
  const { year, month } = ymd(from);
  const startMonth = config.fiscalYearStartMonth;
  const startYear =
    Number(month) >= startMonth ? Number(year) : Number(year) - 1;
  return `${startYear}${String(startMonth).padStart(2, "0")}01`;
}

export function datevHeader(input: DatevBatchInput): string {
  const fields: string[] = [
    '"EXTF"',
    "700",
    "21",
    '"Buchungsstapel"',
    "13",
    timestamp(input.createdAt),
    "",
    '"RE"',
    textField(input.exportedBy, 25) || '""',
    '""',
    input.config.consultantNumber,
    input.config.clientNumber,
    fiscalYearStart(input.config, input.from),
    String(input.config.accountLength),
    compactDate(input.from),
    compactDate(input.to),
    textField(input.label, 30) || '""',
    '""',
    "1",
    "0",
    "0",
    '"EUR"',
    "",
    '""',
    "",
    "",
    `"${input.config.chart.slice(3)}"`,
    "",
    "",
    '""',
    '""',
  ];
  return fields.join(";");
}

export function datevAccount(
  input: DatevConnectionConfig,
  kind: DatevRevenueKind,
) {
  return input.revenueAccounts[kind];
}

export function datevBookingRow(
  config: DatevConnectionConfig,
  line: DatevBookingLine,
): string {
  const row: string[] = Array.from({ length: DATEV_COLUMNS.length }, () => "");
  const debit =
    line.kind === "invoice" ? line.grossCents >= 0 : line.grossCents < 0;
  row[COLUMN.amount] = datevAmount(line.grossCents);
  row[COLUMN.debitCredit] = debit ? '"S"' : '"H"';
  row[COLUMN.currency] = '"EUR"';
  row[COLUMN.account] = config.debtorAccount;
  row[COLUMN.contraAccount] = datevAccount(config, line.revenue);
  row[COLUMN.documentDate] = ddmm(line.issueDate);
  row[COLUMN.documentField1] = textField(
    line.documentNumber.replace(/[^A-Za-z0-9$&%*+\-/.]/g, "").slice(-36),
    36,
  );
  row[COLUMN.postingText] = textField(line.customerName, 60);
  if (line.revenue === "reverseCharge" && line.customerVatId) {
    row[COLUMN.euVatId] = textField(line.customerVatId.replace(/\s/g, ""), 15);
  }
  row[COLUMN.fixation] = "0";
  row[COLUMN.serviceDate] = ddmmyyyy(line.deliveryDate);
  row[COLUMN.dueDate] = ddmmyyyy(line.dueDate);
  return row.join(";");
}

export function buildDatevBuchungsstapel(input: DatevBatchInput): Uint8Array {
  const lines = [
    datevHeader(input),
    DATEV_COLUMNS.map((column) => `"${column}"`).join(";"),
    ...input.lines.map((line) => datevBookingRow(input.config, line)),
  ];
  return encodeWindows1252(`${lines.join("\r\n")}\r\n`);
}

export function datevFileName(input: Pick<DatevBatchInput, "from" | "to">) {
  return `EXTF_Buchungsstapel_${compactDate(input.from)}_${compactDate(input.to)}.csv`;
}

export type DatevAttachment = {
  fileName: string;
  content: string;
};

export function buildDatevArchive(
  input: DatevBatchInput,
  attachments: readonly DatevAttachment[],
): Uint8Array {
  const files: Record<string, Uint8Array> = {
    [datevFileName(input)]: buildDatevBuchungsstapel(input),
  };
  for (const attachment of attachments) {
    files[`Belege/${attachment.fileName}`] = strToU8(attachment.content);
  }
  return zipSync(files, { mtime: input.createdAt });
}
