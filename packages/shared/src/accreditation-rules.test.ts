import { describe, expect, it } from "vitest";
import { ACCREDITATION_BODY_CODES } from "./accreditation";
import {
  ACCREDITATION_BODY_RULES,
  MRA_FALLBACK_RULES,
  accreditationBodyRules,
  bodyStatementFor,
  fillBodyStatement,
} from "./accreditation-rules";

describe("accreditation body rules", () => {
  it("every rule names a known body and cites at least one source", () => {
    for (const [code, rules] of Object.entries(ACCREDITATION_BODY_RULES)) {
      expect(ACCREDITATION_BODY_CODES, code).toContain(code);
      expect(rules.sources.length, code).toBeGreaterThan(0);
    }
  });

  it("a body without its own rule falls back to the mutual-recognition rule, which withholds the mark on a partly outside certificate", () => {
    for (const code of ["belac", "pca", "scc", "oaa", "other", null]) {
      expect(accreditationBodyRules(code)).toBe(MRA_FALLBACK_RULES);
    }
    expect(MRA_FALLBACK_RULES.partlyOutside).toBe("withhold_mark");
  });

  it("a profile read before the body field existed is Cgcre", () => {
    expect(accreditationBodyRules(undefined)).toBe(
      ACCREDITATION_BODY_RULES.cgcre,
    );
  });

  it("keeps the Cgcre sentence exactly as prescribed", () => {
    expect(ACCREDITATION_BODY_RULES.cgcre?.insideStatement?.text).toBe(
      "Laboratório de Calibração acreditado pela Cgcre de acordo com a ABNT NBR ISO/IEC 17025, sob o número {number}",
    );
  });

  it("asks for the EA-4/02 sentence of NIT-DICLA-021 A.6.2 only with Cgcre", () => {
    const asking = Object.entries(ACCREDITATION_BODY_RULES)
      .filter(([, rules]) => rules.statesUncertaintyEvaluationGuide)
      .map(([code]) => code);
    expect(asking).toEqual(["cgcre"]);
    expect(MRA_FALLBACK_RULES.statesUncertaintyEvaluationGuide).toBe(false);
  });

  it("fills the UKAS phrase without variation", () => {
    const statement = ACCREDITATION_BODY_RULES.ukas?.insideStatement ?? null;
    expect(
      fillBodyStatement(statement?.text ?? "", {
        number: "0123",
        lab: "Acme Calibration",
      }),
    ).toBe(
      "Acme Calibration, a UKAS accredited calibration laboratory No. 0123",
    );
  });

  it("uses a statement that must be translated only in its own language", () => {
    const cofrac = ACCREDITATION_BODY_RULES.cofrac?.insideStatement ?? null;
    expect(bodyStatementFor(cofrac, "fr-CA")).toBe(cofrac);
    expect(bodyStatementFor(cofrac, "en")).toBeNull();
    const ukas = ACCREDITATION_BODY_RULES.ukas?.insideStatement ?? null;
    expect(bodyStatementFor(ukas, "pt-BR")).toBe(ukas);
  });

  it("names no mutual-recognition mark, which is changing", () => {
    expect(JSON.stringify(ACCREDITATION_BODY_RULES)).not.toMatch(
      /ILAC MRA|Global ACI MRA Mark/,
    );
  });
});
