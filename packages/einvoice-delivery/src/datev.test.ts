import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import {
  DATEV_COLUMNS,
  buildDatevArchive,
  buildDatevBuchungsstapel,
  datevAmount,
  datevFileName,
  encodeWindows1252,
  fiscalYearStart,
  type DatevBatchInput,
} from "./datev";

const config = {
  provider: "datev",
  consultantNumber: "29098",
  clientNumber: "55003",
  fiscalYearStartMonth: 1,
  accountLength: 4,
  chart: "SKR03",
  debtorAccount: "10000",
  revenueAccounts: {
    domestic: "8400",
    reducedRate: "8300",
    reverseCharge: "8337",
    export: "8338",
    exempt: "8100",
  },
  includeEInvoices: true,
} as const;

const input: DatevBatchInput = {
  config,
  from: "2026-11-01",
  to: "2026-11-30",
  createdAt: new Date("2026-12-01T09:30:00.123Z"),
  exportedBy: "Anna Müller",
  label: "Rechnungen November",
  lines: [
    {
      documentNumber: "RE-2026-0101",
      kind: "invoice",
      issueDate: "2026-11-15",
      deliveryDate: "2026-11-10",
      dueDate: "2026-11-29",
      customerName: 'Mess "Technik" GmbH – Werk Süd',
      customerVatId: null,
      revenue: "domestic",
      grossCents: 1_428_00,
    },
    {
      documentNumber: "RE-2026-0102",
      kind: "invoice",
      issueDate: "2026-11-20",
      deliveryDate: null,
      dueDate: null,
      customerName: "Métrologie SARL",
      customerVatId: "FR 12 345678901",
      revenue: "reverseCharge",
      grossCents: 500_00,
    },
    {
      documentNumber: "GS-2026-0003",
      kind: "credit_note",
      issueDate: "2026-11-25",
      deliveryDate: null,
      dueDate: null,
      customerName: "Mess Technik GmbH",
      customerVatId: null,
      revenue: "domestic",
      grossCents: 119_00,
    },
  ],
};

function decode(bytes: Uint8Array): string {
  return new TextDecoder("windows-1252").decode(bytes);
}

describe("DATEV Buchungsstapel", () => {
  it("writes the 31-field EXTF header for format 700/21/13", () => {
    const [header] = decode(buildDatevBuchungsstapel(input)).split("\r\n");
    const fields = header?.split(";") ?? [];
    expect(fields).toHaveLength(31);
    expect(fields.slice(0, 6)).toEqual([
      '"EXTF"',
      "700",
      "21",
      '"Buchungsstapel"',
      "13",
      "20261201093000123",
    ]);
    expect(fields[10]).toBe("29098");
    expect(fields[11]).toBe("55003");
    expect(fields[12]).toBe("20260101");
    expect(fields[13]).toBe("4");
    expect(fields[14]).toBe("20261101");
    expect(fields[15]).toBe("20261130");
    expect(fields[20]).toBe("0");
    expect(fields[21]).toBe('"EUR"');
    expect(fields[26]).toBe('"03"');
  });

  it("writes the 125 column titles and one 125-field row per document", () => {
    const lines = decode(buildDatevBuchungsstapel(input)).split("\r\n");
    expect(DATEV_COLUMNS).toHaveLength(125);
    expect(lines[1]?.split(";")).toHaveLength(125);
    const first = lines[2]?.split(";") ?? [];
    expect(first).toHaveLength(125);
    expect(first.slice(0, 10)).toEqual([
      "1428,00",
      '"S"',
      '"EUR"',
      "",
      "",
      "",
      "10000",
      "8400",
      "",
      "1511",
    ]);
    expect(first[10]).toBe('"RE-2026-0101"');
    expect(first[13]).toBe('"Mess ""Technik"" GmbH - Werk Süd"');
    expect(first[113]).toBe("0");
    expect(first[114]).toBe("10112026");
    expect(first[116]).toBe("29112026");
    const reverse = lines[3]?.split(";") ?? [];
    expect(reverse[7]).toBe("8337");
    expect(reverse[39]).toBe('"FR12345678901"');
    const credit = lines[4]?.split(";") ?? [];
    expect(credit.slice(0, 2)).toEqual(["119,00", '"H"']);
    expect(lines.at(-1)).toBe("");
  });

  it("encodes in Windows-1252, keeping umlauts and replacing what it cannot hold", () => {
    expect(Array.from(encodeWindows1252("Süß €"))).toEqual([
      0x53, 0xfc, 0xdf, 0x20, 0x80,
    ]);
    expect(Array.from(encodeWindows1252("✓"))).toEqual([0x3f]);
    expect(datevAmount(-12_345)).toBe("123,45");
    expect(datevAmount(5)).toBe("0,05");
  });

  it("starts the fiscal year in the configured month", () => {
    expect(
      fiscalYearStart({ ...config, fiscalYearStartMonth: 7 }, "2026-03-01"),
    ).toBe("20250701");
    expect(
      fiscalYearStart({ ...config, fiscalYearStartMonth: 7 }, "2026-08-01"),
    ).toBe("20260701");
  });

  it("packs the batch and the e-invoices in one archive", () => {
    const archive = unzipSync(
      buildDatevArchive(input, [
        { fileName: "RE-2026-0101.xrechnung-ubl.xml", content: "<Invoice/>" },
      ]),
    );
    expect(new Set(Object.keys(archive))).toEqual(
      new Set(["Belege/RE-2026-0101.xrechnung-ubl.xml", datevFileName(input)]),
    );
    expect(datevFileName(input)).toBe(
      "EXTF_Buchungsstapel_20261101_20261130.csv",
    );
    expect(
      strFromU8(
        archive["Belege/RE-2026-0101.xrechnung-ubl.xml"] ?? new Uint8Array(),
      ),
    ).toBe("<Invoice/>");
  });
});
