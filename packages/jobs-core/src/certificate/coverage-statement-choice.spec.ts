import { certificateMessages, fillMessage } from "@calibra-facil/documents";
import { describe, expect, it } from "vitest";

import {
  buildCoverageStatement,
  type CertificateCoverage,
  type CoverageRowFacts,
} from "./coverage-statement";

const m = certificateMessages(null);

const P95: CertificateCoverage = { kind: "probability", probability: "0.95" };
const PER_POINT: CertificateCoverage = { kind: "per_point" };
const FIXED: CertificateCoverage = { kind: "factor", probability: "0.9545" };

const probability95 = fillMessage(m.coverageProbabilityApproximate, {
  percent: "95",
});

function statement(
  rows: CoverageRowFacts[],
  coverage: CertificateCoverage = P95,
): string {
  return buildCoverageStatement({ rows, coverage, messages: m });
}

describe("the coverage sentence a certificate prints", () => {
  it("states one fixed factor only when every row carries it", () => {
    expect(
      statement(
        [{ coverageFactor: "2,00" }, { coverageFactor: "2,00" }],
        FIXED,
      ),
    ).toBe(fillMessage(m.coverageFactorStated, { k: "2,00", percent: "95" }));
    const perPoint = fillMessage(m.coverageFactorPerPoint, { percent: "95" });
    expect(
      statement([{ coverageFactor: "2,00" }, { coverageFactor: null }], FIXED),
    ).toBe(perPoint);
    expect(statement([{ coverageFactor: "2,00" }, {}], FIXED)).toBe(perPoint);
    expect(
      statement(
        [{ coverageFactor: "2,00" }, { coverageFactor: "2,50" }],
        FIXED,
      ),
    ).toBe(perPoint);
  });

  it("reads past a row that has no factor or no degrees of freedom", () => {
    expect(
      statement([
        { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" },
        { coverageFactor: null, effectiveDegreesOfFreedom: null },
        {},
      ]),
    ).toBe(
      fillMessage(m.coverageInfiniteDof, {
        k: "2,00",
        probability: probability95,
      }),
    );
  });

  it("states the factor per point, normal or t, when the rows differ", () => {
    expect(
      statement([
        { coverageFactor: "2,00", effectiveDegreesOfFreedom: "∞" },
        { coverageFactor: "1,96", effectiveDegreesOfFreedom: "∞" },
      ]),
    ).toBe(
      fillMessage(m.coveragePerPointNormal, { probability: probability95 }),
    );
    expect(
      statement([{ coverageFactor: "2,00" }, { coverageFactor: "1,96" }]),
    ).toBe(
      fillMessage(m.coveragePerPointStudent, { probability: probability95 }),
    );
    expect(
      statement([
        { coverageFactor: "2,31", effectiveDegreesOfFreedom: "8" },
        { coverageFactor: "2,31", effectiveDegreesOfFreedom: "9" },
      ]),
    ).toBe(
      fillMessage(m.coverageStudentPerPointDof, {
        k: "2,31",
        probability: probability95,
      }),
    );
  });

  it("names the dominant distribution only when it is one for every row with one k", () => {
    const named = (distribution: string, coverage: CertificateCoverage = P95) =>
      fillMessage(m.coverageDominantDistribution, {
        k: "1,65",
        distribution,
        probability:
          coverage.kind === "per_point"
            ? m.coverageProbabilityPerPoint
            : probability95,
      });
    for (const [distribution, name] of [
      ["rectangular", m.distributionRectangular],
      ["triangular", m.distributionTriangular],
      ["uShaped", m.distributionUShaped],
    ] as const) {
      expect(
        statement([
          { coverageFactor: "1,65", dominantDistribution: distribution },
          { coverageFactor: "1,65", dominantDistribution: distribution },
        ]),
      ).toBe(named(name));
    }
    expect(
      statement(
        [{ coverageFactor: "1,65", dominantDistribution: "rectangular" }],
        PER_POINT,
      ),
    ).toBe(named(m.distributionRectangular, PER_POINT));
    const perPoint = fillMessage(m.coverageDominantPerPoint, {
      probability: probability95,
    });
    expect(
      statement([
        { coverageFactor: "1,65", dominantDistribution: "rectangular" },
        { coverageFactor: "1,65", dominantDistribution: "triangular" },
      ]),
    ).toBe(perPoint);
    expect(
      statement([
        { coverageFactor: "1,65", dominantDistribution: "rectangular" },
        { coverageFactor: "1,65", effectiveDegreesOfFreedom: "∞" },
      ]),
    ).toBe(perPoint);
    expect(
      statement([
        { coverageFactor: "1,65", dominantDistribution: "rectangular" },
        { coverageFactor: "1,90", dominantDistribution: "rectangular" },
      ]),
    ).toBe(perPoint);
  });

  it("adds the kept-Student note only to a stated probability", () => {
    const rows: CoverageRowFacts[] = [
      {
        coverageFactor: "2,00",
        effectiveDegreesOfFreedom: "∞",
        dominantKeptStudent: "triangular",
      },
    ];
    expect(statement(rows)).toContain(
      fillMessage(m.coverageDominantKeptStudent, {
        distribution: m.distributionTriangular,
        percent: "95",
      }),
    );
    expect(statement(rows, PER_POINT)).toBe(
      fillMessage(m.coverageInfiniteDof, {
        k: "2,00",
        probability: m.coverageProbabilityPerPoint,
      }),
    );
  });
});
