import { describe, expect, it } from "vitest";
import {
  CREDIT_NOTE_RULES,
  creditNoteNumber,
  creditNoteRuleFor,
} from "./credit-notes";
import { SUPPORTED_COUNTRIES } from "./types";

describe("credit-note rules per country", () => {
  it("has a rule for every supported country", () => {
    expect(Object.keys(CREDIT_NOTE_RULES).sort()).toEqual(
      [...SUPPORTED_COUNTRIES].sort(),
    );
  });

  it("refuses Brazil, where an NFS-e is cancelled or substituted, and Mexico, where a CFDI de egreso is the instrument", () => {
    expect(creditNoteRuleFor("BR")).toEqual({
      allowed: false,
      refusal: "nfse_cancel_substitute",
    });
    expect(creditNoteRuleFor("MX")).toEqual({
      allowed: false,
      refusal: "cfdi_egreso",
    });
  });

  it("reads a laboratory without a country as Brazilian", () => {
    expect(creditNoteRuleFor(null).allowed).toBe(false);
    expect(creditNoteRuleFor(" ").allowed).toBe(false);
  });

  it("issues a tax credit note in its own series where the app issues the invoice", () => {
    expect(creditNoteRuleFor("FR")).toEqual({
      allowed: true,
      instrument: "credit_note",
      series: "AV",
      voidIssued: false,
    });
    expect(creditNoteRuleFor("de")).toMatchObject({
      instrument: "credit_note",
      series: "RK",
    });
    expect(creditNoteRuleFor("CA")).toMatchObject({ voidIssued: true });
  });

  it("issues a credit statement where the tax document comes from a national system", () => {
    for (const country of ["BE", "ES", "IT", "PT", "PL"]) {
      expect(creditNoteRuleFor(country)).toMatchObject({
        allowed: true,
        instrument: "credit_statement",
      });
    }
    expect(creditNoteRuleFor("JP")).toMatchObject({
      instrument: "credit_statement",
      series: "CN",
    });
  });

  it("numbers a credit note by series, year and a four-digit sequence", () => {
    expect(creditNoteNumber("AV", 2026, 7)).toBe("AV-2026-0007");
    expect(creditNoteNumber("R", 2027, 12345)).toBe("R-2027-12345");
  });
});
