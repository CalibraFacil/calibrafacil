import { describe, expect, it } from "vitest";

import { frozenSealOf } from "./frozen-seal";

// #416: the job page names the seal only for a certificate frozen under Cgcre;
// it reads the body the certificate was frozen with, not the lab's current one.
describe("frozenSealOf", () => {
  const seal = { accredited: true, evaluatedAt: "2026-05-20T10:00:00.000Z" };

  it("carries the body the certificate was frozen with", () => {
    expect(frozenSealOf(seal, "a2la")).toEqual({
      accredited: true,
      withheldReason: null,
      evaluatedAt: "2026-05-20T10:00:00.000Z",
      bodyCode: "a2la",
    });
  });

  it("reads a certificate frozen before the body existed as Cgcre", () => {
    expect(frozenSealOf(seal)?.bodyCode).toBe("cgcre");
    expect(frozenSealOf(seal, null)?.bodyCode).toBe("cgcre");
  });

  it("has no decision for a record approved before the seal was frozen", () => {
    expect(frozenSealOf(null, "a2la")).toBeNull();
  });
});
