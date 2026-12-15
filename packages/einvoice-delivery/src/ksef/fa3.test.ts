import { describe, expect, it } from "vitest";
import {
  CALIBRATIONS,
  DE_CUSTOMER,
  PL_CUSTOMER,
  PL_LAB,
  billingSource,
  taxLine,
} from "../clearance-fixtures.testing";
import { validateFa3 } from "../validation.testing";
import { buildFa3 } from "./fa3";

const CREATED_AT = new Date("2026-12-14T10:15:00Z");

function build(source: ReturnType<typeof billingSource>, correction = null) {
  return buildFa3({
    source,
    createdAt: CREATED_AT,
    systemName: "CalibraFácil",
    correction,
  });
}

describe("FA(3) from an issued billing document", { timeout: 30_000 }, () => {
  it("a domestic invoice at 23% with a discount and a bank account passes the official XSD", async () => {
    const result = build(
      billingSource({
        number: "FV-2026-0042",
        seller: PL_LAB,
        buyer: PL_CUSTOMER,
        currency: "PLN",
        items: CALIBRATIONS,
        tax: taxLine("standard", "23"),
        discountCents: 1_000,
        bank: true,
      }),
    );
    if (!result.ok) throw new Error(result.problems.join(","));
    expect(await validateFa3(result.xml)).toEqual([]);
    expect(result.sellerNip).toBe("2234567895");
    expect(result.xml).toContain("<P_13_1>264.50</P_13_1>");
    expect(result.xml).toContain("<P_14_1>60.84</P_14_1>");
    expect(result.xml).toContain("<P_15>325.34</P_15>");
    expect(result.xml).toContain("<RodzajFaktury>VAT</RodzajFaktury>");
    expect(result.xml).toContain("<NIP>5260250274</NIP>");
    expect(result.xml).toContain("<KRS>0000028860</KRS>");
  });

  it("a service to an EU business is outside Polish VAT and carries the reverse-charge annotation", async () => {
    const result = build(
      billingSource({
        number: "FV-2026-0043",
        seller: PL_LAB,
        buyer: DE_CUSTOMER,
        currency: "EUR",
        items: CALIBRATIONS,
        tax: taxLine("reverse_charge", "0"),
      }),
    );
    if (!result.ok) throw new Error(result.problems.join(","));
    expect(await validateFa3(result.xml)).toEqual([]);
    expect(result.xml).toContain("<KodUE>DE</KodUE>");
    expect(result.xml).toContain("<NrVatUE>811907980</NrVatUE>");
    expect(result.xml).toContain("<P_12>np II</P_12>");
    expect(result.xml).toContain("<P_18>1</P_18>");
    expect(result.xml).toContain("<P_13_9>274.50</P_13_9>");
  });

  it("an exempt sale names its legal basis", async () => {
    const result = build(
      billingSource({
        number: "FV-2026-0044",
        seller: PL_LAB,
        buyer: PL_CUSTOMER,
        currency: "PLN",
        items: CALIBRATIONS,
        tax: taxLine("exempt", "0", "VAT", "art. 43 ust. 1 pkt 18"),
      }),
    );
    if (!result.ok) throw new Error(result.problems.join(","));
    expect(await validateFa3(result.xml)).toEqual([]);
    expect(result.xml).toContain("<P_19>1</P_19>");
    expect(result.xml).toContain("<P_12>zw</P_12>");
  });

  it("a foreign-currency invoice gives the VAT in złoty", async () => {
    const result = build(
      billingSource({
        number: "FV-2026-0045",
        seller: PL_LAB,
        buyer: PL_CUSTOMER,
        currency: "EUR",
        items: CALIBRATIONS,
        tax: taxLine("standard", "23"),
        taxCurrency: { currency: "PLN", taxCents: 26_890 },
      }),
    );
    if (!result.ok) throw new Error(result.problems.join(","));
    expect(await validateFa3(result.xml)).toEqual([]);
    expect(result.xml).toContain("<P_14_1W>268.90</P_14_1W>");
  });

  it("a credit note is a correcting invoice that points at the original's KSeF number", async () => {
    const result = buildFa3({
      source: billingSource({
        kind: "credit_note",
        number: "KOR-2026-0001",
        seller: PL_LAB,
        buyer: PL_CUSTOMER,
        currency: "PLN",
        items: CALIBRATIONS.slice(1),
        tax: taxLine("standard", "23"),
        precedingInvoice: { number: "FV-2026-0042", issueDate: "2026-12-01" },
      }),
      createdAt: CREATED_AT,
      systemName: "CalibraFácil",
      correction: {
        originalNumber: "FV-2026-0042",
        originalIssueDate: "2026-12-01",
        originalKsefNumber: "2234567895-20261201-0100001AF629-AF",
        reason: "Rabat",
      },
    });
    if (!result.ok) throw new Error(result.problems.join(","));
    expect(await validateFa3(result.xml)).toEqual([]);
    expect(result.xml).toContain("<RodzajFaktury>KOR</RodzajFaktury>");
    expect(result.xml).toContain(
      "<NrKSeFFaKorygowanej>2234567895-20261201-0100001AF629-AF</NrKSeFFaKorygowanej>",
    );
    expect(result.xml).toContain("<P_15>-158.67</P_15>");
  });

  it("refuses without the seller's NIP, a rate FA(3) has no field for, or a credit with no original", () => {
    const noNip = build(
      billingSource({
        number: "X",
        seller: { ...PL_LAB, identifiers: [] },
        buyer: PL_CUSTOMER,
        currency: "PLN",
        items: CALIBRATIONS,
        tax: taxLine("standard", "19"),
      }),
    );
    expect(noNip).toEqual({
      ok: false,
      problems: ["seller_nip_missing", "unsupported_rate"],
    });
    const orphan = build(
      billingSource({
        kind: "credit_note",
        number: "KOR-1",
        seller: PL_LAB,
        buyer: PL_CUSTOMER,
        currency: "PLN",
        items: CALIBRATIONS,
        tax: taxLine("standard", "23"),
      }),
    );
    expect(orphan).toEqual({ ok: false, problems: ["original_missing"] });
  });
});
