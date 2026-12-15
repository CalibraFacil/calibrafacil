import { describe, expect, it } from "vitest";
import {
  accreditationUsesSeal,
  ACCREDITATION_BODY_CODES,
  accreditationBodyName,
  accreditationNumberProblem,
  accreditationNumberText,
  isAccreditationBodyCode,
  resolveAccreditationScheme,
  accreditationBoundDay,
  accreditationDayToInstant,
  ACCREDITATION_NUMBER_PREFIX,
  ACCREDITATION_SEAL_FONT_FAMILY,
  ACCREDITATION_SEAL_SCHEME,
  ACCREDITATION_SEAL_SCHEME_LINE1,
  ACCREDITATION_SEAL_SCHEME_LINE2,
  formatAccreditationNumber,
  getAccreditationStatus,
  normalizeAccreditationNumber,
  decideAccreditationSeal,
  isAccreditationSealEligible,
  issuedScopeVerdict,
  scopeVerdictOfEvaluation,
  type AccreditationSealEligibilityParams,
  resolveIssuedAccreditationSeal,
  accreditationSealWithheldMessage,
  ACCREDITATION_SEAL_WITHHELD_MESSAGES_PT,
} from "./accreditation";

const PASS = { status: "PASS", findings: [] };

const shouldRenderAccreditationSeal = (
  params: AccreditationSealEligibilityParams & { scopeEvaluation?: unknown },
) => isAccreditationSealEligible(params);

describe("normalizeAccreditationNumber", () => {
  it("REQ-ACCR-001: strips prefix and separators, returns digits only", () => {
    expect(normalizeAccreditationNumber("RBC 0123")).toBe("0123");
    expect(normalizeAccreditationNumber("CAL-0123")).toBe("0123");
    expect(normalizeAccreditationNumber("0123")).toBe("0123");
  });

  it("REQ-ACCR-002: truncates to the first 6 digits when input has more", () => {
    expect(normalizeAccreditationNumber("1234567")).toBe("123456");
    expect(normalizeAccreditationNumber("CAL 9876543")).toBe("987654");
  });

  it("REQ-ACCR-003: returns empty string when input contains no digits", () => {
    expect(normalizeAccreditationNumber("")).toBe("");
    expect(normalizeAccreditationNumber("CAL")).toBe("");
    expect(normalizeAccreditationNumber("RBC")).toBe("");
  });
});

describe("formatAccreditationNumber", () => {
  it("REQ-ACCR-004: returns CAL-prefixed display string for digit-bearing input", () => {
    expect(formatAccreditationNumber("0123")).toBe("CAL 0123");
    expect(formatAccreditationNumber("CAL-0123")).toBe("CAL 0123");
    expect(formatAccreditationNumber("RBC 9999")).toBe("CAL 9999");
  });

  it("REQ-ACCR-005: returns null for null input", () => {
    expect(formatAccreditationNumber(null)).toBeNull();
  });

  it("REQ-ACCR-005: returns null for undefined input", () => {
    expect(formatAccreditationNumber(undefined)).toBeNull();
  });

  it("REQ-ACCR-005: returns null for a string with no digits", () => {
    expect(formatAccreditationNumber("CAL")).toBeNull();
    expect(formatAccreditationNumber("")).toBeNull();
  });
});

describe("getAccreditationStatus", () => {
  it("REQ-ACCR-006: returns inactive when accreditationActive is false", () => {
    expect(getAccreditationStatus({ accreditationActive: false })).toBe(
      "inactive",
    );
  });

  it("REQ-ACCR-006: returns inactive when accreditationActive is null", () => {
    expect(getAccreditationStatus({ accreditationActive: null })).toBe(
      "inactive",
    );
  });

  it("REQ-ACCR-006: returns inactive when accreditationActive is undefined", () => {
    expect(getAccreditationStatus({})).toBe("inactive");
  });

  it("REQ-ACCR-007: returns active when flag is true and number has digits", () => {
    expect(
      getAccreditationStatus({
        accreditationActive: true,
        accreditationNumber: "0123",
      }),
    ).toBe("active");

    expect(
      getAccreditationStatus({
        accreditationActive: true,
        accreditationNumber: "CAL-9999",
      }),
    ).toBe("active");
  });

  it("REQ-ACCR-008: returns incomplete when flag is true but number is missing", () => {
    expect(getAccreditationStatus({ accreditationActive: true })).toBe(
      "incomplete",
    );
  });

  it("REQ-ACCR-008: returns incomplete when flag is true but number is null", () => {
    expect(
      getAccreditationStatus({
        accreditationActive: true,
        accreditationNumber: null,
      }),
    ).toBe("incomplete");
  });

  it("REQ-ACCR-008: returns incomplete when flag is true but number has no digits", () => {
    expect(
      getAccreditationStatus({
        accreditationActive: true,
        accreditationNumber: "CAL",
      }),
    ).toBe("incomplete");
  });
});

describe("legacy eligibility (records approved before migration 0120)", () => {
  const activeLab = { accreditationActive: true, accreditationNumber: "9999" };
  const inactiveLab = {
    accreditationActive: false,
    accreditationNumber: "9999",
  };

  it("REQ-ACCR-010: returns true when lab is active and method is in accredited scope", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: activeLab,
        methodAccreditedScope: true,
      }),
    ).toBe(true);
  });

  it("REQ-ACCR-011: returns false when lab is active but methodAccreditedScope is false", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: activeLab,
        methodAccreditedScope: false,
      }),
    ).toBe(false);
  });

  it("REQ-ACCR-011: returns false when lab is active but methodAccreditedScope is null", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: activeLab,
        methodAccreditedScope: null,
      }),
    ).toBe(false);
  });

  it("REQ-ACCR-011: returns false when lab is active but methodAccreditedScope is undefined", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: activeLab,
        methodAccreditedScope: undefined,
      }),
    ).toBe(false);
  });

  it("REQ-ACCR-010+011: returns false when lab is inactive even if scope is true", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: inactiveLab,
        methodAccreditedScope: true,
      }),
    ).toBe(false);
  });
});

describe("seal constants", () => {
  it("REQ-ACCR-012: ACCREDITATION_SEAL_SCHEME equals the exact regulated string", () => {
    expect(ACCREDITATION_SEAL_SCHEME).toBe("ABNT NBR ISO/IEC 17025");
  });

  it("REQ-ACCR-012: the two rendered lines concatenate back to the scheme string", () => {
    expect(
      `${ACCREDITATION_SEAL_SCHEME_LINE1} ${ACCREDITATION_SEAL_SCHEME_LINE2}`,
    ).toBe(ACCREDITATION_SEAL_SCHEME);
  });

  it("REQ-ACCR-012: ACCREDITATION_NUMBER_PREFIX equals the exact regulated string", () => {
    expect(ACCREDITATION_NUMBER_PREFIX).toBe("CAL");
  });

  it("REQ-ACCR-012: the pre-rev.27 wording is gone from the seal", () => {
    expect(ACCREDITATION_SEAL_SCHEME).not.toContain("Calibração");
    expect(ACCREDITATION_SEAL_SCHEME).toContain("ABNT");
  });

  it("REQ-ACCR-013: the seal font stack names Arial first", () => {
    const families = ACCREDITATION_SEAL_FONT_FAMILY.split(",").map((family) =>
      family.trim().replaceAll('"', ""),
    );
    expect(families[0]).toBe("Arial");
    expect(families).not.toContain("Carlito");
    expect(families).not.toContain("Calibri");
  });
});

describe("external-provider results suppress the seal", () => {
  const accreditedLab = {
    accreditationActive: true,
    accreditationNumber: "9999",
  };

  it("REQ-ACCR-014: any external-provider result suppresses the seal", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: accreditedLab,
        methodAccreditedScope: true,
        hasExternalProviderResults: true,
      }),
    ).toBe(false);
  });

  it("REQ-ACCR-014: it overrides an otherwise fully accredited certificate", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: accreditedLab,
        methodAccreditedScope: true,
      }),
    ).toBe(true);
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: accreditedLab,
        methodAccreditedScope: true,
        hasExternalProviderResults: true,
      }),
    ).toBe(false);
  });

  it("REQ-ACCR-014: absent or false leaves today's behaviour untouched", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: accreditedLab,
        methodAccreditedScope: true,
        hasExternalProviderResults: false,
      }),
    ).toBe(true);
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: accreditedLab,
        methodAccreditedScope: true,
      }),
    ).toBe(true);
  });
});

describe("accreditation vigência window", () => {
  const base = { accreditationActive: true, accreditationNumber: "9999" };
  const from = new Date("2024-03-01T00:00:00.000Z");
  const until = new Date("2027-03-01T00:00:00.000Z");

  it("REQ-CMP-VIG-002: outside [validFrom, validUntil] the seal never renders and status is 'expired'", () => {
    const lab = {
      ...base,
      accreditationValidFrom: from,
      accreditationValidUntil: until,
    };
    const after = new Date("2027-06-01T00:00:00.000Z");
    const before = new Date("2024-01-01T00:00:00.000Z");

    expect(getAccreditationStatus(lab, after)).toBe("expired");
    expect(getAccreditationStatus(lab, before)).toBe("expired");
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab,
        methodAccreditedScope: true,
        atDate: after,
      }),
    ).toBe(false);
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab,
        methodAccreditedScope: true,
        atDate: before,
      }),
    ).toBe(false);
  });

  it("inside the window the seal renders as before", () => {
    const lab = {
      ...base,
      accreditationValidFrom: from,
      accreditationValidUntil: until,
    };
    const inside = new Date("2026-07-05T12:00:00.000Z");
    expect(getAccreditationStatus(lab, inside)).toBe("active");
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab,
        methodAccreditedScope: true,
        atDate: inside,
      }),
    ).toBe(true);
  });

  it("REQ-CMP-VIG-004: orgs without a window keep the current behavior (no gate)", () => {
    const lab = {
      ...base,
      accreditationValidFrom: null,
      accreditationValidUntil: null,
    };
    expect(getAccreditationStatus(lab, new Date("2099-01-01"))).toBe("active");
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab,
        methodAccreditedScope: true,
        atDate: new Date("2099-01-01"),
      }),
    ).toBe(true);
  });

  it("half-open configs gate on the side that exists", () => {
    const untilOnly = { ...base, accreditationValidUntil: until };
    expect(getAccreditationStatus(untilOnly, new Date("2026-01-01"))).toBe(
      "active",
    );
    expect(getAccreditationStatus(untilOnly, new Date("2028-01-01"))).toBe(
      "expired",
    );

    const fromOnly = { ...base, accreditationValidFrom: from };
    expect(getAccreditationStatus(fromOnly, new Date("2024-01-01"))).toBe(
      "expired",
    );
    expect(getAccreditationStatus(fromOnly, new Date("2099-01-01"))).toBe(
      "active",
    );
  });

  it("accepts ISO-string dates (hydrated rows)", () => {
    const lab = {
      ...base,
      accreditationValidFrom: "2024-03-01T00:00:00.000Z",
      accreditationValidUntil: "2027-03-01T00:00:00.000Z",
    };
    expect(getAccreditationStatus(lab, new Date("2028-01-01"))).toBe("expired");
    expect(getAccreditationStatus(lab, new Date("2026-01-01"))).toBe("active");
  });

  it("expired still reports 'inactive'/'incomplete' first when those apply", () => {
    expect(
      getAccreditationStatus(
        {
          accreditationActive: false,
          accreditationValidUntil: new Date("2020-01-01"),
        },
        new Date("2026-01-01"),
      ),
    ).toBe("inactive");
    expect(
      getAccreditationStatus(
        {
          accreditationActive: true,
          accreditationNumber: "",
          accreditationValidUntil: new Date("2020-01-01"),
        },
        new Date("2026-01-01"),
      ),
    ).toBe("incomplete");
  });
});

describe("legacy eligibility — scope-override downgrade", () => {
  const activeLab = { accreditationActive: true, accreditationNumber: "9999" };

  it("suppresses the seal when a scope-override justification is frozen on the job", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: activeLab,
        methodAccreditedScope: true,
        scopeOverrideJustification: "Cliente exigiu emissão fora do escopo.",
      }),
    ).toBe(false);
  });

  it("keeps the seal when the override field is null, absent or blank", () => {
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: activeLab,
        methodAccreditedScope: true,
        scopeOverrideJustification: null,
      }),
    ).toBe(true);
    expect(
      shouldRenderAccreditationSeal({
        scopeEvaluation: PASS,
        lab: activeLab,
        methodAccreditedScope: true,
        scopeOverrideJustification: "   ",
      }),
    ).toBe(true);
  });
});

describe("accreditation vigência window — laboratory calendar days", () => {
  const base = { accreditationActive: true, accreditationNumber: "9999" };

  describe.each([
    {
      shape: "stored by the lab-day anchor (00:00 / 23:59:59.999 -03:00)",
      from: "2027-03-01T03:00:00.000Z",
      until: "2027-03-06T02:59:59.999Z",
    },
    {
      shape: "legacy UTC anchor (UTC 00:00 / UTC 23:59:59.999)",
      from: "2027-03-01T00:00:00.000Z",
      until: "2027-03-05T23:59:59.999Z",
    },
  ])("window 2027-03-01..2027-03-05 $shape", ({ from, until }) => {
    const lab = {
      ...base,
      accreditationValidFrom: from,
      accreditationValidUntil: until,
    };

    it("REQ-CMP-VIG-002: an issue at 23:30 -03:00 on the last day is inside the window", () => {
      const issuedAt = new Date("2027-03-05T23:30:00-03:00");
      expect(getAccreditationStatus(lab, issuedAt)).toBe("active");
      expect(
        shouldRenderAccreditationSeal({
          scopeEvaluation: PASS,
          lab,
          methodAccreditedScope: true,
          atDate: issuedAt,
        }),
      ).toBe(true);
    });

    it("REQ-CMP-VIG-002: an issue at 00:30 -03:00 on the next day is outside the window", () => {
      const issuedAt = new Date("2027-03-06T00:30:00-03:00");
      expect(getAccreditationStatus(lab, issuedAt)).toBe("expired");
      expect(
        shouldRenderAccreditationSeal({
          scopeEvaluation: PASS,
          lab,
          methodAccreditedScope: true,
          atDate: issuedAt,
        }),
      ).toBe(false);
    });

    it("REQ-CMP-VIG-002: the first day counts from 00:00 -03:00 and not before", () => {
      expect(
        getAccreditationStatus(lab, new Date("2027-03-01T00:30:00-03:00")),
      ).toBe("active");
      expect(
        getAccreditationStatus(lab, new Date("2027-02-28T23:30:00-03:00")),
      ).toBe("expired");
    });
  });

  it("reads a stored bound as the calendar day it names", () => {
    expect(accreditationBoundDay("2027-03-01T03:00:00.000Z")).toBe(
      "2027-03-01",
    );
    expect(accreditationBoundDay("2027-03-01T00:00:00.000Z")).toBe(
      "2027-03-01",
    );
    expect(accreditationBoundDay("2027-03-06T02:59:59.999Z")).toBe(
      "2027-03-05",
    );
    expect(accreditationBoundDay("2027-03-05T23:59:59.999Z")).toBe(
      "2027-03-05",
    );
    expect(accreditationBoundDay(null)).toBeNull();
    expect(accreditationBoundDay("not a date")).toBeNull();
  });

  it("anchors a day to 00:00 and 23:59:59.999 in São Paulo", () => {
    expect(
      accreditationDayToInstant("2027-03-01", "start")?.toISOString(),
    ).toBe("2027-03-01T03:00:00.000Z");
    expect(accreditationDayToInstant("2027-03-05", "end")?.toISOString()).toBe(
      "2027-03-06T02:59:59.999Z",
    );
    expect(
      accreditationDayToInstant("2018-11-20", "start")?.toISOString(),
    ).toBe("2018-11-20T02:00:00.000Z");
    expect(accreditationDayToInstant("2019-02-16", "end")?.toISOString()).toBe(
      "2019-02-17T02:59:59.999Z",
    );
    expect(accreditationDayToInstant("2027-02-30", "start")).toBeNull();
    expect(accreditationDayToInstant("2027-13-01", "end")).toBeNull();
    expect(accreditationDayToInstant("03/05/2027", "end")).toBeNull();
  });
});

describe("decideAccreditationSeal — the registered scope decides", () => {
  const lab = {
    accreditationActive: true,
    accreditationNumber: "9999",
    accreditationValidFrom: new Date("2026-01-01T12:00:00.000Z"),
    accreditationValidUntil: new Date("2027-01-01T12:00:00.000Z"),
  };
  const issueDate = new Date("2026-06-01T12:00:00.000Z");
  const decide = (
    overrides: Partial<Parameters<typeof decideAccreditationSeal>[0]> = {},
  ) =>
    decideAccreditationSeal({
      lab,
      atDate: issueDate,
      scopeEvaluation: { ...PASS, pointsTotal: 3 },
      ...overrides,
    });
  const out = { kind: "out_of_scope" };
  const below = { kind: "u_below_cmc" };
  const unresolved = { kind: "not_evaluated" };

  it("seals a calibration whose every point is inside the scope, with no per-method switch", () => {
    expect(decide()).toEqual({
      accredited: true,
      withheldReason: null,
      verdict: "inside",
      outsidePointsMarked: false,
    });
  });

  it.each([
    ["OUT_OF_SCOPE", [out, out, out], "scope_out_of_scope", "outside"],
    ["U_BELOW_CMC", [below, below, below], "scope_u_below_cmc", "outside"],
    ["OUT_OF_SCOPE", [out, below, below], "scope_out_of_scope", "outside"],
    ["NO_SCOPE_LINES", [], "scope_no_scope_lines", "outside"],
    [
      "PARTIALLY_EVALUATED",
      [unresolved],
      "scope_partially_evaluated",
      "unverified",
    ],
    ["NOT_EVALUATED", [], "scope_not_evaluated", "unverified"],
    ["SOMETHING_NEW", [], "scope_partially_evaluated", "unverified"],
  ])("withholds the mark on %s %j", (status, findings, reason, verdict) => {
    expect(
      decide({ scopeEvaluation: { status, findings, pointsTotal: 3 } }),
    ).toEqual({
      accredited: false,
      withheldReason: reason,
      verdict,
      outsidePointsMarked: false,
    });
  });

  it("a stated U below the CMC is outside the scope, never marked", () => {
    const decision = decide({
      scopeEvaluation: {
        status: "U_BELOW_CMC",
        findings: [below],
        pointsTotal: 1,
      },
    });
    expect(decision.accredited).toBe(false);
    expect(decision.verdict).toBe("outside");
    expect(decision.withheldReason).toBe("scope_u_below_cmc");
  });

  it("with Cgcre, a certificate with some points outside the scope carries no mark", () => {
    const decision = decide({
      scopeEvaluation: {
        status: "OUT_OF_SCOPE",
        findings: [out],
        pointsTotal: 3,
      },
    });
    expect(decision).toEqual({
      accredited: false,
      withheldReason: "scope_partly_outside",
      verdict: "partly_outside",
      outsidePointsMarked: false,
    });
  });

  it.each([
    "ukas",
    "cofrac",
    "enac",
    "a2la",
    "anab",
    "ias",
    "nvlap",
    "dakks",
    "inab",
    "rva",
    "aa",
  ])(
    "with %s, a partly outside certificate keeps the mark and identifies the outside points",
    (code) => {
      const decision = decide({
        lab: { ...lab, accreditationBodyCode: code },
        scopeEvaluation: {
          status: "U_BELOW_CMC",
          findings: [below],
          pointsTotal: 3,
        },
      });
      expect(decision).toEqual({
        accredited: true,
        withheldReason: null,
        verdict: "partly_outside",
        outsidePointsMarked: true,
      });
    },
  );

  it.each(["accredia", "ema", "ipac", "belac", "pca", "scc", "oaa", "other"])(
    "with %s, a partly outside certificate carries no mark",
    (code) => {
      expect(
        decide({
          lab: {
            ...lab,
            accreditationBodyCode: code,
            accreditationBody: "Some body",
          },
          scopeEvaluation: {
            status: "OUT_OF_SCOPE",
            findings: [out],
            pointsTotal: 3,
          },
        }).accredited,
      ).toBe(false);
    },
  );

  it("is not partly outside when the other points could not be compared", () => {
    expect(
      decide({
        scopeEvaluation: {
          status: "OUT_OF_SCOPE",
          findings: [out, unresolved],
          pointsTotal: 2,
        },
      }).verdict,
    ).toBe("outside");
  });

  it("withholds the mark when there is no evaluation at all", () => {
    expect(decide({ scopeEvaluation: null })).toEqual({
      accredited: false,
      withheldReason: "scope_not_assessed",
      verdict: "unverified",
      outsidePointsMarked: false,
    });
  });

  it("a PASS that carries a not_evaluated finding never seals", () => {
    expect(
      decide({
        scopeEvaluation: {
          status: "PASS",
          findings: [unresolved],
        },
      }).withheldReason,
    ).toBe("scope_partially_evaluated");
  });

  it("a lab without an active accreditation is 'not accredited', whatever the points", () => {
    for (const changed of [
      { lab: { ...lab, accreditationActive: false } },
      { lab: { ...lab, accreditationNumber: "" } },
      { atDate: new Date("2027-06-01T12:00:00.000Z") },
    ]) {
      const decision = decide(changed);
      expect(decision.accredited).toBe(false);
      expect(decision.verdict).toBe("not_accredited");
    }
    expect(
      decide({ lab: { ...lab, accreditationActive: false } }).withheldReason,
    ).toBe("lab_accreditation_inactive");
    expect(
      decide({ lab: { ...lab, accreditationNumber: "" } }).withheldReason,
    ).toBe("lab_accreditation_incomplete");
    expect(
      decide({ atDate: new Date("2025-06-01T12:00:00.000Z") }).withheldReason,
    ).toBe("lab_accreditation_expired");
  });

  it("external-provider results withhold the mark", () => {
    expect(decide({ hasExternalProviderResults: true }).withheldReason).toBe(
      "external_provider_results",
    );
  });

  it("eligibility ignores the verdict, which is what legacy records were sealed under", () => {
    expect(
      isAccreditationSealEligible({
        lab,
        methodAccreditedScope: true,
        atDate: issueDate,
      }),
    ).toBe(true);
  });

  it("every reason has a pt-BR message without 'rastreável'", () => {
    for (const [code, message] of Object.entries(
      ACCREDITATION_SEAL_WITHHELD_MESSAGES_PT,
    )) {
      expect(message.length).toBeGreaterThan(10);
      expect(message.toLowerCase()).not.toContain("rastreáv");
      expect(accreditationSealWithheldMessage(code)).toBe(message);
    }
    expect(accreditationSealWithheldMessage(null)).toBeNull();
  });
});

describe("scope verdicts", () => {
  it("counts the points: some confirmed inside and some outside is partly outside", () => {
    expect(
      scopeVerdictOfEvaluation({
        status: "OUT_OF_SCOPE",
        findings: [{ kind: "out_of_scope" }],
        pointsTotal: 4,
      }),
    ).toBe("partly_outside");
    expect(
      scopeVerdictOfEvaluation({
        status: "OUT_OF_SCOPE",
        findings: [{ kind: "out_of_scope" }],
      }),
    ).toBe("outside");
  });

  it("reads a verdict back from an input frozen before verdicts existed", () => {
    expect(issuedScopeVerdict({ accredited: true })).toBe("inside");
    expect(
      issuedScopeVerdict({
        accredited: false,
        withheldReason: "lab_accreditation_inactive",
      }),
    ).toBe("not_accredited");
    expect(
      issuedScopeVerdict({
        accredited: false,
        withheldReason: "scope_not_evaluated",
      }),
    ).toBe("unverified");
    expect(
      issuedScopeVerdict({
        accredited: false,
        withheldReason: "method_not_in_scope",
      }),
    ).toBe("outside");
    expect(
      issuedScopeVerdict({ accredited: false, verdict: "partly_outside" }),
    ).toBe("partly_outside");
  });
});

describe("resolveIssuedAccreditationSeal", () => {
  const legacy = {
    lab: { accreditationActive: true, accreditationNumber: "9999" },
    methodAccreditedScope: true,
  };

  it("the frozen decision wins over the lab's current fields", () => {
    expect(
      resolveIssuedAccreditationSeal({
        frozenSeal: {
          accredited: false,
          withheldReason: "scope_out_of_scope",
        },
        legacy,
      }),
    ).toEqual({
      accredited: false,
      withheldReason: "scope_out_of_scope",
      verdict: "outside",
      source: "frozen",
    });
    expect(
      resolveIssuedAccreditationSeal({
        frozenSeal: { accredited: true },
        legacy: { ...legacy, methodAccreditedScope: false },
      }).accredited,
    ).toBe(true);
  });

  it("a record without a frozen decision keeps the rule it was issued under", () => {
    expect(
      resolveIssuedAccreditationSeal({ frozenSeal: null, legacy }),
    ).toEqual({
      accredited: true,
      withheldReason: null,
      verdict: "inside",
      source: "legacy",
    });
    expect(
      resolveIssuedAccreditationSeal({
        frozenSeal: { accredited: "yes" },
        legacy: { ...legacy, methodAccreditedScope: false },
      }).accredited,
    ).toBe(false);
  });
});

describe("accrediting body", () => {
  it("lists Cgcre, the ILAC MRA bodies a laboratory is likely to hold, and other", () => {
    expect(ACCREDITATION_BODY_CODES).toEqual([
      "cgcre",
      "a2la",
      "anab",
      "ias",
      "nvlap",
      "scc",
      "cala",
      "ema",
      "oaa",
      "ukas",
      "dakks",
      "cofrac",
      "enac",
      "accredia",
      "belac",
      "inab",
      "ipac",
      "rva",
      "pca",
      "aa",
      "other",
    ]);
    expect(isAccreditationBodyCode("a2la")).toBe(true);
    expect(isAccreditationBodyCode("A2LA")).toBe(false);
    expect(isAccreditationBodyCode("inmetro")).toBe(false);
    expect(isAccreditationBodyCode(null)).toBe(false);
  });

  it("names the body: the listed name, the free text for other, Cgcre when the field predates the body", () => {
    expect(accreditationBodyName({ accreditationBodyCode: "a2la" })).toBe(
      "A2LA",
    );
    expect(
      accreditationBodyName({
        accreditationBodyCode: "dakks",
        accreditationBody: "stale free text",
      }),
    ).toBe("DAkkS");
    expect(
      accreditationBodyName({
        accreditationBodyCode: "other",
        accreditationBody: "  Organismo Exemplo ",
      }),
    ).toBe("Organismo Exemplo");
    expect(
      accreditationBodyName({
        accreditationBodyCode: "other",
        accreditationBody: " ",
      }),
    ).toBeNull();
    expect(accreditationBodyName({})).toBe("Cgcre");
    expect(
      accreditationBodyName({
        accreditationBodyCode: null,
        accreditationBody: "Cgcre/Inmetro",
      }),
    ).toBe("Cgcre/Inmetro");
  });

  it("only Cgcre (or a profile without the field) prints the seal scheme", () => {
    expect(resolveAccreditationScheme({}).kind).toBe("cgcre");
    expect(
      resolveAccreditationScheme({ accreditationBodyCode: "cgcre" }).kind,
    ).toBe("cgcre");
    for (const code of ACCREDITATION_BODY_CODES.filter((c) => c !== "cgcre")) {
      expect(
        resolveAccreditationScheme({
          accreditationBodyCode: code,
          accreditationBody: "Outro",
        }),
        code,
      ).toMatchObject({ kind: "text", bodyCode: code });
    }
  });
});

describe("accreditationNumberText", () => {
  it("REGRESSION #416: an A2LA number 7486.01 prints 7486.01, never CAL 748601", () => {
    const lab = {
      accreditationBodyCode: "a2la",
      accreditationNumber: "7486.01",
    };
    expect(accreditationNumberText(lab)).toBe("7486.01");
    expect(accreditationNumberText(lab)).not.toBe("CAL 748601");
  });

  it("prints another body's number exactly as stored (trimmed), letters and separators included", () => {
    for (const number of [
      "D-K-12345-01-00",
      "123/LC10.456",
      "2-1234",
      "Lab Code 200123-0",
    ]) {
      expect(
        accreditationNumberText({
          accreditationBodyCode: "other",
          accreditationBody: "X",
          accreditationNumber: ` ${number} `,
        }),
      ).toBe(number);
    }
    expect(
      accreditationNumberText({
        accreditationBodyCode: "ukas",
        accreditationNumber: " ",
      }),
    ).toBeNull();
  });

  it("keeps the Cgcre form unchanged: CAL and the digits", () => {
    expect(accreditationNumberText({ accreditationNumber: "0123" })).toBe(
      "CAL 0123",
    );
    expect(
      accreditationNumberText({
        accreditationBodyCode: "cgcre",
        accreditationNumber: "RBC 0123",
      }),
    ).toBe("CAL 0123");
    expect(
      accreditationNumberText({
        accreditationBodyCode: "cgcre",
        accreditationNumber: "0123",
      }),
    ).toBe(formatAccreditationNumber("0123"));
  });
});

describe("accreditationNumberProblem", () => {
  it("accepts what bodies issue and an empty value", () => {
    for (const value of [
      "7486.01",
      "0123",
      "D-K-12345-01-00",
      "123/LC10.456",
      "Nº 12 (cal)",
      "",
      "  ",
    ]) {
      expect(accreditationNumberProblem(value), value).toBeNull();
    }
  });

  it("refuses control characters, markup and a value over 64 characters", () => {
    expect(accreditationNumberProblem("<b>1</b>")).toBe("invalid_characters");
    expect(accreditationNumberProblem("12\n34")).toBe("invalid_characters");
    expect(accreditationNumberProblem("-12")).toBe("invalid_characters");
    expect(accreditationNumberProblem("1".repeat(65))).toBe("too_long");
    expect(accreditationNumberProblem("1".repeat(64))).toBeNull();
  });
});

describe("getAccreditationStatus with a body", () => {
  const active = { accreditationActive: true };

  it("an A2LA laboratory with a dotted number is active", () => {
    expect(
      getAccreditationStatus({
        ...active,
        accreditationBodyCode: "a2la",
        accreditationNumber: "7486.01",
      }),
    ).toBe("active");
  });

  it("another body's number needs no digit pattern", () => {
    expect(
      getAccreditationStatus({
        ...active,
        accreditationBodyCode: "other",
        accreditationBody: "Organismo",
        accreditationNumber: "ABC",
      }),
    ).toBe("active");
  });

  it("is incomplete without a chosen body, with an unknown one, or with other and no name", () => {
    for (const profile of [
      { accreditationBodyCode: null },
      { accreditationBodyCode: "inmetro" },
      { accreditationBodyCode: "other", accreditationBody: null },
    ]) {
      expect(
        getAccreditationStatus({
          ...active,
          accreditationNumber: "0123",
          ...profile,
        }),
        JSON.stringify(profile),
      ).toBe("incomplete");
    }
  });

  it("a profile read before the body existed is Cgcre, as before", () => {
    expect(
      getAccreditationStatus({ ...active, accreditationNumber: "0123" }),
    ).toBe("active");
    expect(
      getAccreditationStatus({
        ...active,
        accreditationBodyCode: "cgcre",
        accreditationNumber: "RBC",
      }),
    ).toBe("incomplete");
  });

  it("withholds the seal for a laboratory without a body", () => {
    expect(
      decideAccreditationSeal({
        lab: {
          ...active,
          accreditationBodyCode: null,
          accreditationNumber: "0123",
        },
        scopeEvaluation: PASS,
      }),
    ).toEqual({
      accredited: false,
      withheldReason: "lab_accreditation_incomplete",
      verdict: "not_accredited",
      outsidePointsMarked: false,
    });
  });
});

describe("accreditationUsesSeal", () => {
  it("only Cgcre, a lab without a body and a record read before the body existed speak of the seal", () => {
    expect(accreditationUsesSeal("cgcre")).toBe(true);
    expect(accreditationUsesSeal(null)).toBe(true);
    expect(accreditationUsesSeal(undefined)).toBe(true);
    for (const code of ACCREDITATION_BODY_CODES.filter((c) => c !== "cgcre")) {
      expect(accreditationUsesSeal(code), code).toBe(false);
    }
  });
});
