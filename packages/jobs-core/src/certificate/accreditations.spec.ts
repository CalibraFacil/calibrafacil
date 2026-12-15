import { describe, expect, it } from "vitest";
import {
  applicableAccreditations,
  freezeAccreditation,
  type AccreditationCandidate,
} from "./accreditations";

function row(
  overrides: Partial<AccreditationCandidate> & { id: number },
): AccreditationCandidate {
  return {
    unitId: null,
    bodyCode: "ema",
    bodyName: null,
    number: `N-${overrides.id}`,
    scopeLabel: null,
    grantedAt: null,
    validFrom: null,
    validUntil: null,
    active: true,
    markImageKey: null,
    combinedMarkImageKey: null,
    combinedMarkAuthorized: false,
    markOnLabels: false,
    ...overrides,
  };
}

describe("the accreditations a certificate prints", () => {
  const mass = row({ id: 1, number: "M-245" });
  const temperature = row({ id: 2, number: "T-171" });
  const otherUnit = row({ id: 3, unitId: 9, number: "V-96" });
  const accreditations = [mass, temperature, otherUnit];

  it("are the ones whose scope lines covered the results", () => {
    expect(
      applicableAccreditations({
        accreditations,
        unitId: 1,
        scopeLines: [
          { id: 10, accreditationId: 1 },
          { id: 20, accreditationId: 2 },
        ],
        matchedScopeLineIds: [20],
      }).map((entry) => entry.number),
    ).toEqual(["T-171"]);
    expect(
      applicableAccreditations({
        accreditations,
        unitId: 1,
        scopeLines: [
          { id: 10, accreditationId: 1 },
          { id: 20, accreditationId: 2 },
        ],
        matchedScopeLineIds: [10, 20],
      }).map((entry) => entry.number),
    ).toEqual(["M-245", "T-171"]);
  });

  it("count a line linked to no accreditation as the primary one", () => {
    expect(
      applicableAccreditations({
        accreditations,
        unitId: 1,
        scopeLines: [{ id: 10, accreditationId: null }],
        matchedScopeLineIds: [10],
      }).map((entry) => entry.id),
    ).toEqual([1]);
  });

  it("fall back to the primary one when the scope named none", () => {
    expect(
      applicableAccreditations({
        accreditations,
        unitId: 1,
        scopeLines: [],
        matchedScopeLineIds: null,
      }).map((entry) => entry.id),
    ).toEqual([1]);
  });

  it("never print another unit's accreditation, nor an inactive one the scope named", () => {
    expect(
      applicableAccreditations({
        accreditations: [row({ id: 1, active: false }), temperature, otherUnit],
        unitId: 1,
        scopeLines: [
          { id: 10, accreditationId: 1 },
          { id: 30, accreditationId: 3 },
        ],
        matchedScopeLineIds: [10, 30],
      }).map((entry) => entry.id),
    ).toEqual([2]);
  });

  it("are empty for a lab without accreditation rows", () => {
    expect(
      applicableAccreditations({
        accreditations: [],
        unitId: 1,
        scopeLines: [],
        matchedScopeLineIds: [1],
      }),
    ).toEqual([]);
  });

  it("freeze the combined mark only when the body authorized it", () => {
    const images = { mark: "data:mark", combined: "data:combined" };
    expect(
      freezeAccreditation(row({ id: 1 }), images).combinedMarkImage,
    ).toBeNull();
    expect(
      freezeAccreditation(row({ id: 1, combinedMarkAuthorized: true }), images)
        .combinedMarkImage,
    ).toBe("data:combined");
    expect(
      freezeAccreditation(
        row({ id: 1, grantedAt: new Date(Date.UTC(2019, 2, 14)) }),
        images,
      ).grantedAt,
    ).toBe("2019-03-14");
  });
});
