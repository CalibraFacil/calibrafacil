import { describe, expect, it } from "vitest";

import { frozenSealOf } from "./frozen-seal";

describe("frozenSealOf", () => {
  const seal = { accredited: true, evaluatedAt: "2026-05-20T10:00:00.000Z" };

  it("carries the body the certificate was frozen with", () => {
    expect(frozenSealOf(seal, "a2la")).toEqual({
      accredited: true,
      withheldReason: null,
      evaluatedAt: "2026-05-20T10:00:00.000Z",
      bodyCode: "a2la",
      verdict: "inside",
      outsidePointsMarked: false,
    });
  });

  it("reads the frozen scope verdict, and derives it for a seal frozen before verdicts", () => {
    expect(
      frozenSealOf({
        accredited: true,
        evaluatedAt: "2026-12-14T10:00:00.000Z",
        verdict: "partly_outside",
        outsidePointsMarked: true,
      }),
    ).toMatchObject({ verdict: "partly_outside", outsidePointsMarked: true });
    expect(
      frozenSealOf({
        accredited: false,
        evaluatedAt: "2026-05-20T10:00:00.000Z",
        withheldReason: "lab_accreditation_inactive",
      })?.verdict,
    ).toBe("not_accredited");
  });

  it("reads a certificate frozen before the body existed as Cgcre", () => {
    expect(frozenSealOf(seal)?.bodyCode).toBe("cgcre");
    expect(frozenSealOf(seal, null)?.bodyCode).toBe("cgcre");
  });

  it("has no decision for a record approved before the seal was frozen", () => {
    expect(frozenSealOf(null, "a2la")).toBeNull();
  });
});
