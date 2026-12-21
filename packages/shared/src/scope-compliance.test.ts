import { describe, expect, it } from "vitest";
import {
  evaluateScopeCompliance,
  evaluateScopeComplianceWithLines,
  extractScopeEvaluationPoints,
  type AccreditedScopeLineLike,
  type ScopeEvaluationPoint,
} from "./scope-compliance";

const AT_DATE = new Date("2026-07-15T12:00:00Z");

const massLine: AccreditedScopeLineLike = {
  id: 1,
  quantityKind: "mass",
  rangeMin: 0,
  rangeMax: 500,
  rangeUnit: "g",
  cmcType: "fixed",
  cmcA: 0.01,
  cmcB: null,
  cmcUnit: "g",
  coverageFactor: 2,
};

function point(overrides: Partial<ScopeEvaluationPoint>): ScopeEvaluationPoint {
  return {
    value: 100,
    unit: "g",
    expandedUncertainty: 0.02,
    uncertaintyUnit: "g",
    coverageProbability: "0.9545",
    ...overrides,
  };
}

describe("evaluateScopeCompliance", () => {
  it("passes when U is above the CMC", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ expandedUncertainty: 0.02 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
    expect(result.findings).toEqual([]);
    expect(result.pointsEvaluated).toBe(1);
  });

  it("passes the U == CMC boundary (ILAC P14: 'not less than')", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ expandedUncertainty: 0.01 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
  });

  it("flags U one step below the CMC", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ expandedUncertainty: 0.009 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("U_BELOW_CMC");
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({
      kind: "u_below_cmc",
      cmcValue: "0.01",
      cmcUnit: "g",
      scopeLineId: 1,
    });
  });

  it("treats range edges as in scope (inclusive bounds)", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ value: 0 }), point({ value: 500 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
    expect(result.pointsEvaluated).toBe(2);
  });

  it("flags a point just outside the range as out of scope", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ value: 500.01 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("OUT_OF_SCOPE");
    expect(result.findings[0]?.kind).toBe("out_of_scope");
  });

  it("matches ranges across units of the same kind without float noise", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ value: 0.5, unit: "kg", expandedUncertainty: 0.02 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
  });

  it("compares the stated U with the CMC as stated, whatever k produced it (ILAC-P14 5.5)", () => {
    const cmcOne: AccreditedScopeLineLike = { ...massLine, cmcA: 1 };
    const at = (expandedUncertainty: number) =>
      evaluateScopeCompliance({
        scopeLines: [cmcOne],
        points: [point({ expandedUncertainty })],
        atDate: AT_DATE,
      });
    expect(at(0.9).status).toBe("U_BELOW_CMC");
    expect(at(1).status).toBe("PASS");
    expect(at(1.6).status).toBe("PASS");
    expect(at(2.2).status).toBe("PASS");
    expect(at(0.9).findings[0]).toMatchObject({
      reportedU: "0.9",
      cmcValue: "1",
    });
  });

  it("rounds U once, as the certificate prints it, and compares that exactly", () => {
    const at = (expandedUncertainty: string) =>
      evaluateScopeCompliance({
        scopeLines: [massLine],
        points: [point({ expandedUncertainty })],
        atDate: AT_DATE,
      }).status;
    expect(at("0.009949")).toBe("U_BELOW_CMC");
    expect(at("0.00995")).toBe("PASS");
    expect(at("0.01049")).toBe("PASS");
  });

  it("does not compare a U stated at another coverage probability, and says so", () => {
    for (const coverageProbability of ["0.99", "0.6827", null]) {
      const result = evaluateScopeCompliance({
        scopeLines: [massLine],
        points: [point({ expandedUncertainty: 0.001, coverageProbability })],
        atDate: AT_DATE,
      });
      expect(result.status).toBe("NOT_EVALUATED");
      expect(result.findings[0]).toMatchObject({
        kind: "not_evaluated",
        reason: "coverage_probability",
      });
    }
    expect(
      evaluateScopeCompliance({
        scopeLines: [massLine],
        points: [point({ coverageProbability: "0.95" })],
        atDate: AT_DATE,
      }).status,
    ).toBe("PASS");
  });

  it("evaluates a linear CMC (a + b·x) across the range", () => {
    const linearLine: AccreditedScopeLineLike = {
      ...massLine,
      id: 2,
      cmcType: "linear",
      cmcA: 0.005,
      cmcB: 0.0001,
    };
    const below = evaluateScopeCompliance({
      scopeLines: [linearLine],
      points: [point({ value: 100, expandedUncertainty: 0.012 })],
      atDate: AT_DATE,
    });
    expect(below.status).toBe("U_BELOW_CMC");
    expect(below.findings[0]?.cmcValue).toBeCloseTo(0.015, 12);

    const above = evaluateScopeCompliance({
      scopeLines: [linearLine],
      points: [point({ value: 100, expandedUncertainty: 0.015 })],
      atDate: AT_DATE,
    });
    expect(above.status).toBe("PASS");
  });

  it("supports percent-of-reading CMC expressed through the linear coefficient", () => {
    const relativeLine: AccreditedScopeLineLike = {
      ...massLine,
      id: 3,
      cmcType: "linear",
      cmcA: 0,
      cmcB: 0.0002,
    };
    const result = evaluateScopeCompliance({
      scopeLines: [relativeLine],
      points: [point({ value: 200, expandedUncertainty: 0.04 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
  });

  it("converts the reported U into the CMC unit before comparing", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ expandedUncertainty: 0.00002, uncertaintyUnit: "kg" })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
  });

  it("compares the U as it would be reported (2 significant digits)", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ expandedUncertainty: 0.009996 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
  });

  it("passes when any of several overlapping matching lines covers the U", () => {
    const tighterLine: AccreditedScopeLineLike = {
      ...massLine,
      id: 4,
      cmcA: 0.001,
    };
    const result = evaluateScopeCompliance({
      scopeLines: [massLine, tighterLine],
      points: [point({ expandedUncertainty: 0.005 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
  });

  it("ignores scope lines outside their vigência window", () => {
    const expired: AccreditedScopeLineLike = {
      ...massLine,
      validUntil: "2026-01-01T00:00:00Z",
    };
    const result = evaluateScopeCompliance({
      scopeLines: [expired],
      points: [point({})],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("OUT_OF_SCOPE");
  });

  describe.each([
    {
      shape: "lab-day anchor (00:00 / 23:59:59.999 -03:00)",
      validFrom: "2026-07-01T03:00:00.000Z",
      validUntil: "2026-07-16T02:59:59.999Z",
    },
    {
      shape: "legacy UTC anchor",
      validFrom: "2026-07-01T00:00:00.000Z",
      validUntil: "2026-07-15T23:59:59.999Z",
    },
  ])("vigência window 2026-07-01..2026-07-15, $shape", (window) => {
    const line: AccreditedScopeLineLike = { ...massLine, ...window };

    it("keeps the line in scope at 23:30 -03:00 on its last day", () => {
      const result = evaluateScopeCompliance({
        scopeLines: [line],
        points: [point({})],
        atDate: new Date("2026-07-15T23:30:00-03:00"),
      });
      expect(result.status).toBe("PASS");
    });

    it("drops the line from 00:30 -03:00 on the next day", () => {
      const result = evaluateScopeCompliance({
        scopeLines: [line],
        points: [point({})],
        atDate: new Date("2026-07-16T00:30:00-03:00"),
      });
      expect(result.status).toBe("OUT_OF_SCOPE");
    });
  });

  it("ignores lines of a different quantity kind", () => {
    const temperatureLine: AccreditedScopeLineLike = {
      quantityKind: "temperature",
      rangeMin: -40,
      rangeMax: 150,
      rangeUnit: "°C",
      cmcType: "fixed",
      cmcA: 0.1,
      cmcUnit: "°C",
    };
    const result = evaluateScopeCompliance({
      scopeLines: [temperatureLine],
      points: [point({})],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("OUT_OF_SCOPE");
  });

  it("converts temperature uncertainties as deltas, never absolutes", () => {
    const temperatureLine: AccreditedScopeLineLike = {
      quantityKind: "temperature",
      rangeMin: -40,
      rangeMax: 150,
      rangeUnit: "°C",
      cmcType: "fixed",
      cmcA: 0.1,
      cmcUnit: "°C",
    };
    const result = evaluateScopeCompliance({
      scopeLines: [temperatureLine],
      points: [
        {
          value: 50,
          unit: "°C",
          expandedUncertainty: 0.1,
          uncertaintyUnit: "K",
          coverageProbability: "0.9545",
        },
      ],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
  });

  it("returns NOT_EVALUATED when there are no points", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("NOT_EVALUATED");
    expect(result.pointsTotal).toBe(0);
  });

  it("ranks OUT_OF_SCOPE above U_BELOW_CMC when both occur", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ value: 600 }), point({ expandedUncertainty: 0.001 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("OUT_OF_SCOPE");
    expect(result.findings).toHaveLength(2);
  });
});

describe("extractScopeEvaluationPoints", () => {
  const formulas = [
    {
      outputKey: "incerteza_expandida_antes",
      unit: "g",
      scope: { kind: "table_row", tableKey: "pontos_indicacao" },
      reporting: {
        phase: "before",
        role: "expanded_uncertainty",
        group: "calibration_result",
      },
    },
    {
      outputKey: "incerteza_expandida_apos",
      unit: "g",
      scope: { kind: "table_row", tableKey: "pontos_indicacao" },
      reporting: {
        phase: "after",
        role: "expanded_uncertainty",
        group: "calibration_result",
      },
    },
    {
      outputKey: "u_combinada_apos",
      unit: "g",
      scope: { kind: "table_row", tableKey: "pontos_indicacao" },
      reporting: {
        phase: "after",
        role: "combined_standard_uncertainty",
        group: "uncertainty_budget",
      },
    },
    {
      outputKey: "fator_k_antes",
      scope: { kind: "table_row", tableKey: "pontos_indicacao" },
      reporting: {
        phase: "before",
        role: "coverage_factor",
        group: "uncertainty_budget",
      },
    },
    {
      outputKey: "fator_k_apos",
      scope: { kind: "table_row", tableKey: "pontos_indicacao" },
      reporting: {
        phase: "after",
        role: "coverage_factor",
        group: "uncertainty_budget",
      },
    },
  ];

  const dataFields = [
    {
      key: "pontos_indicacao",
      type: "table",
      pointColumn: "carga_nominal",
      columns: [
        {
          key: "carga_nominal",
          type: "number",
          unit: "g",
          quantityKind: "reference",
        },
        { key: "valor_padrao", type: "number", unit: "g" },
      ],
    },
  ];

  const data = {
    pontos_indicacao: [
      { carga_nominal: 100, valor_padrao: 100.001 },
      { carga_nominal: 200, valor_padrao: 200.002 },
    ],
  };

  it("prefers the as-left (apos) series and pairs rows by index", () => {
    const points = extractScopeEvaluationPoints({
      data,
      results: {
        incerteza_expandida_antes: [0.05, 0.06],
        incerteza_expandida_apos: [0.02, 0.03],
        u_combinada_apos: [0.01, 0.015],
        fator_k_antes: [2.1, 2.2],
        fator_k_apos: [2.0, 2.65],
        __compiledExecution: {
          coverage: { kind: "probability", probability: "0.9545" },
        },
      },
      method: { formulas },
      dataFields,
    });
    expect(points).toEqual([
      {
        value: "100",
        unit: "g",
        expandedUncertainty: "0.02",
        uncertaintyUnit: "g",
        coverageProbability: "0.9545",
        tableKey: "pontos_indicacao",
        rowIndex: 0,
      },
      {
        value: "200",
        unit: "g",
        expandedUncertainty: "0.03",
        uncertaintyUnit: "g",
        coverageProbability: "0.9545",
        tableKey: "pontos_indicacao",
        rowIndex: 1,
      },
    ]);
  });

  it("falls back to the as-found (antes) series when apos has no values", () => {
    const points = extractScopeEvaluationPoints({
      data,
      results: {
        incerteza_expandida_antes: [0.05, 0.06],
        fator_k_antes: [2.1, 2.2],
      },
      method: { formulas },
      dataFields,
    });
    expect(points.map((p) => p.expandedUncertainty)).toEqual(["0.05", "0.06"]);
    expect(points.map((p) => p.coverageProbability)).toEqual([null, null]);
  });

  it("finds no point when no output declares the expanded uncertainty, whatever its key", () => {
    const points = extractScopeEvaluationPoints({
      data,
      results: { incerteza_expandida_apos: [0.02, 0.03] },
      method: {
        formulas: [
          {
            outputKey: "incerteza_expandida_apos",
            unit: "g",
            scope: { kind: "table_row", tableKey: "pontos_indicacao" },
          },
        ],
      },
      dataFields,
    });
    expect(points).toEqual([]);
  });

  it("tolerates comma-decimal strings in rows and results", () => {
    const points = extractScopeEvaluationPoints({
      data: { pontos_indicacao: [{ carga_nominal: "100,5" }] },
      results: { incerteza_expandida_apos: ["0,02"] },
      method: { formulas },
      dataFields,
    });
    expect(points).toEqual([
      {
        value: "100.5",
        unit: "g",
        expandedUncertainty: "0.02",
        uncertaintyUnit: "g",
        coverageProbability: null,
        tableKey: "pontos_indicacao",
        rowIndex: 0,
      },
    ]);
  });

  it("Q52: a declared expanded-uncertainty formula with no result keeps the points, without an uncertainty", () => {
    const points = extractScopeEvaluationPoints({
      data,
      results: { erro_indicacao_apos: [0.001, 0.002] },
      method: { formulas },
      dataFields,
    });
    expect(points.length).toBeGreaterThan(0);
    expect(points.every((p) => p.expandedUncertainty === null)).toBe(true);
  });

  it("returns [] when the method declares no expanded-uncertainty formula at all", () => {
    const points = extractScopeEvaluationPoints({
      data,
      results: { erro_indicacao_apos: [0.001, 0.002] },
      method: { formulas: [] },
      dataFields,
    });
    expect(points).toEqual([]);
  });

  it("returns [] when there are no table rows to pair with", () => {
    const points = extractScopeEvaluationPoints({
      data: {},
      results: { incerteza_expandida_apos: [0.02] },
      method: { formulas },
      dataFields,
    });
    expect(points).toEqual([]);
  });
});

describe("evaluateScopeCompliance — CMC coverage-factor normalization", () => {
  it("takes the CMC as stated, at approximately 95 %, whatever k the scope line records", () => {
    const k3Line: AccreditedScopeLineLike = {
      ...massLine,
      cmcA: 0.3,
      coverageFactor: 3,
    };
    const result = evaluateScopeCompliance({
      scopeLines: [k3Line],
      points: [point({ expandedUncertainty: 0.25 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("U_BELOW_CMC");
    expect(result.findings[0]?.cmcValue).toBe("0.3");
  });
});

describe("extractScopeEvaluationPoints — stored-canonical unit labeling", () => {
  const kgFormulas = [
    {
      outputKey: "incerteza_expandida_apos",
      unit: "kg",
      scope: { kind: "table_row", tableKey: "pontos_indicacao" },
      reporting: {
        role: "expanded_uncertainty",
        group: "calibration_result",
      },
    },
  ];
  const kgDataFields = [
    {
      key: "pontos_indicacao",
      type: "table",
      pointColumn: "carga_nominal",
      columns: [
        {
          key: "carga_nominal",
          type: "number",
          unit: "kg",
          quantityKind: "reference",
        },
      ],
    },
  ];

  it("labels values with the canonical unit when the declared unit shares the asset base kind", () => {
    const points = extractScopeEvaluationPoints({
      data: { pontos_indicacao: [{ carga_nominal: 200000 }] },
      results: {
        incerteza_expandida_apos: [2],
        __compiledExecution: {
          coverage: { kind: "probability", probability: "0.9545" },
        },
      },
      method: { formulas: kgFormulas },
      dataFields: kgDataFields,
      fallbackUnit: "kg",
    });
    expect(points).toEqual([
      {
        value: "200000",
        unit: "g",
        expandedUncertainty: "2",
        uncertaintyUnit: "g",
        coverageProbability: "0.9545",
        tableKey: "pontos_indicacao",
        rowIndex: 0,
      },
    ]);
    const verdict = evaluateScopeCompliance({
      scopeLines: [
        {
          quantityKind: "mass",
          rangeMin: 0,
          rangeMax: 300,
          rangeUnit: "kg",
          cmcType: "fixed",
          cmcA: 1,
          cmcUnit: "g",
        },
      ],
      points,
      atDate: AT_DATE,
    });
    expect(verdict.status).toBe("PASS");
  });

  it("keeps the declared unit literal when no asset base unit exists (nothing was normalized)", () => {
    const points = extractScopeEvaluationPoints({
      data: { pontos_indicacao: [{ carga_nominal: 200 }] },
      results: { incerteza_expandida_apos: [0.002] },
      method: { formulas: kgFormulas },
      dataFields: kgDataFields,
    });
    expect(points[0]?.unit).toBe("kg");
    expect(points[0]?.uncertaintyUnit).toBe("kg");
  });
});

describe("extractScopeEvaluationPoints — sparse result series stay row-aligned", () => {
  it("keeps null result entries in their slots instead of shifting later values", () => {
    const points = extractScopeEvaluationPoints({
      data: {
        pontos_indicacao: [
          { carga_nominal: 100 },
          { carga_nominal: 200 },
          { carga_nominal: 500 },
        ],
      },
      results: { incerteza_expandida_apos: [null, 0.02, 0.03] },
      method: {
        formulas: [
          {
            outputKey: "incerteza_expandida_apos",
            unit: "g",
            scope: { kind: "table_row", tableKey: "pontos_indicacao" },
            reporting: {
              role: "expanded_uncertainty",
              group: "calibration_result",
            },
          },
        ],
      },
      dataFields: [
        {
          key: "pontos_indicacao",
          type: "table",
          pointColumn: "carga_nominal",
          columns: [
            {
              key: "carga_nominal",
              type: "number",
              unit: "g",
              quantityKind: "reference",
            },
          ],
        },
      ],
    });
    expect(points).toHaveLength(3);
    expect(points[0]).toMatchObject({
      value: "100",
      expandedUncertainty: null,
    });
    expect(points[1]).toMatchObject({
      value: "200",
      expandedUncertainty: "0.02",
    });
    expect(points[2]).toMatchObject({
      value: "500",
      expandedUncertainty: "0.03",
    });
  });
});

describe("Q52 — a point without an uncertainty is not evaluated, never dropped", () => {
  const formulas = [
    {
      outputKey: "incerteza_expandida_apos",
      unit: "g",
      scope: { kind: "table_row", tableKey: "pontos_indicacao" },
      reporting: {
        role: "expanded_uncertainty",
        group: "calibration_result",
      },
    },
  ];
  const dataFields = [
    {
      key: "pontos_indicacao",
      type: "table",
      pointColumn: "carga_nominal",
      columns: [
        {
          key: "carga_nominal",
          type: "number",
          unit: "g",
          quantityKind: "reference",
        },
      ],
    },
  ];

  it("a row with a point and a shorter U series keeps the extra point with a null U", () => {
    const points = extractScopeEvaluationPoints({
      data: {
        pontos_indicacao: [{ carga_nominal: 100 }, { carga_nominal: 200 }],
      },
      results: { incerteza_expandida_apos: [0.02] },
      method: { formulas },
      dataFields,
    });
    expect(points.map((p) => p.expandedUncertainty)).toEqual(["0.02", null]);
  });

  it("a row without a measurement point is still not a point", () => {
    const points = extractScopeEvaluationPoints({
      data: {
        pontos_indicacao: [{ carga_nominal: "" }, { carga_nominal: 200 }],
      },
      results: { incerteza_expandida_apos: [0.02, 0.03] },
      method: { formulas },
      dataFields,
    });
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({
      value: "200",
      expandedUncertainty: "0.03",
    });
  });

  it("a table whose declared U formula produced nothing is still evaluated", () => {
    const points = extractScopeEvaluationPoints({
      data: { pontos_indicacao: [{ carga_nominal: 100 }] },
      results: { incerteza_expandida_apos: [null] },
      method: { formulas },
      dataFields,
    });
    expect(points).toHaveLength(1);
    expect(points[0]?.expandedUncertainty).toBeNull();
  });

  it("an in-scope point with no U is a not_evaluated finding ('sem incerteza'), so the job is at most PARTIALLY_EVALUATED", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [
        point({ expandedUncertainty: 0.02 }),
        point({ value: 200, expandedUncertainty: null }),
      ],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PARTIALLY_EVALUATED");
    expect(result.pointsEvaluated).toBe(1);
    expect(result.pointsTotal).toBe(2);
    const finding = result.findings.find((f) => f.kind === "not_evaluated");
    expect(finding?.pointValue).toBe(200);
    expect(finding?.message).toContain("sem incerteza");
  });

  it("only points without U make the job NOT_EVALUATED, never PASS", () => {
    expect(
      evaluateScopeCompliance({
        scopeLines: [massLine],
        points: [point({ expandedUncertainty: null })],
        atDate: AT_DATE,
      }).status,
    ).toBe("NOT_EVALUATED");
  });

  it("an out-of-scope point is adverse whether or not it has a U (out of scope wins)", () => {
    expect(
      evaluateScopeCompliance({
        scopeLines: [massLine],
        points: [point({ value: 99999, expandedUncertainty: null })],
        atDate: AT_DATE,
      }).status,
    ).toBe("OUT_OF_SCOPE");
  });
});

describe("extractScopeEvaluationPoints — every uncertainty-bearing table is evaluated", () => {
  it("extracts points from BOTH tables when two carry their own U series", () => {
    const points = extractScopeEvaluationPoints({
      data: {
        pontos_indicacao: [{ carga_nominal: 100 }],
        pontos_faixa_2: [{ carga_nominal: 5000 }],
      },
      results: {
        incerteza_expandida_apos: [0.02],
        incerteza_expandida_faixa_2_apos: [5],
      },
      method: {
        formulas: [
          {
            outputKey: "incerteza_expandida_apos",
            unit: "g",
            scope: { kind: "table_row", tableKey: "pontos_indicacao" },
            reporting: {
              role: "expanded_uncertainty",
              group: "calibration_result",
            },
          },
          {
            outputKey: "incerteza_expandida_faixa_2_apos",
            unit: "g",
            scope: { kind: "table_row", tableKey: "pontos_faixa_2" },
            reporting: {
              role: "expanded_uncertainty",
              group: "calibration_result",
            },
          },
        ],
      },
      dataFields: [
        {
          key: "pontos_indicacao",
          type: "table",
          pointColumn: "carga_nominal",
          columns: [
            {
              key: "carga_nominal",
              type: "number",
              unit: "g",
              quantityKind: "reference",
            },
          ],
        },
        {
          key: "pontos_faixa_2",
          type: "table",
          pointColumn: "carga_nominal",
          columns: [
            {
              key: "carga_nominal",
              type: "number",
              unit: "g",
              quantityKind: "reference",
            },
          ],
        },
      ],
    });
    expect(points.map((p) => Number(p.value)).sort((a, b) => a - b)).toEqual([
      100, 5000,
    ]);
  });

  it("still prefers the as-left series within each table", () => {
    const points = extractScopeEvaluationPoints({
      data: { pontos_indicacao: [{ carga_nominal: 100 }] },
      results: {
        incerteza_expandida_antes: [0.09],
        incerteza_expandida_apos: [0.02],
      },
      method: {
        formulas: [
          {
            outputKey: "incerteza_expandida_antes",
            unit: "g",
            scope: { kind: "table_row", tableKey: "pontos_indicacao" },
            reporting: {
              phase: "before",
              role: "expanded_uncertainty",
              group: "calibration_result",
            },
          },
          {
            outputKey: "incerteza_expandida_apos",
            unit: "g",
            scope: { kind: "table_row", tableKey: "pontos_indicacao" },
            reporting: {
              phase: "after",
              role: "expanded_uncertainty",
              group: "calibration_result",
            },
          },
        ],
      },
      dataFields: [
        {
          key: "pontos_indicacao",
          type: "table",
          pointColumn: "carga_nominal",
          columns: [
            {
              key: "carga_nominal",
              type: "number",
              unit: "g",
              quantityKind: "reference",
            },
          ],
        },
      ],
    });
    expect(points).toHaveLength(1);
    expect(points[0]?.expandedUncertainty).toBe("0.02");
  });
});

describe("evaluateScopeCompliance — unresolvable points surface as not_evaluated findings", () => {
  it("emits a not_evaluated finding instead of a silent skip", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [
        {
          value: 100,
          unit: "g",
          expandedUncertainty: 0.02,
          uncertaintyUnit: "unidade-desconhecida",
          coverageProbability: "0.9545",
        },
      ],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("NOT_EVALUATED");
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]).toMatchObject({ kind: "not_evaluated" });
    expect(result.findings[0]?.message).toContain("Verifique manualmente");
  });

  it("Q42: is PARTIALLY_EVALUATED, never PASS, when other points pass but one could not be compared", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [
        point({ expandedUncertainty: 0.02 }),
        {
          value: 200,
          unit: "g",
          expandedUncertainty: 0.02,
          uncertaintyUnit: "unidade-desconhecida",
          coverageProbability: "0.9545",
        },
      ],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PARTIALLY_EVALUATED");
    expect(result.pointsEvaluated).toBe(1);
    expect(
      result.findings.filter((f) => f.kind === "not_evaluated"),
    ).toHaveLength(1);
  });
});

describe("evaluateScopeCompliance — Q42 verdict precedence", () => {
  const unresolvable = {
    value: 200,
    unit: "g",
    expandedUncertainty: 0.02,
    uncertaintyUnit: "unidade-desconhecida",
    coverageProbability: "0.9545",
  };

  it("an adverse point wins over an unevaluated one", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ expandedUncertainty: 0.0001 }), unresolvable],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("U_BELOW_CMC");
  });

  it("every point compared and clean is PASS", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [point({ expandedUncertainty: 0.02 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
    expect(result.findings).toHaveLength(0);
  });
});

describe("evaluateScopeCompliance — instrument type and method of a scope line", () => {
  const line: AccreditedScopeLineLike = {
    id: 7,
    quantityKind: "mass",
    rangeMin: 0,
    rangeMax: 500,
    rangeUnit: "g",
    cmcType: "fixed",
    cmcA: 0.01,
    cmcUnit: "g",
  };
  const point: ScopeEvaluationPoint = {
    value: 100,
    unit: "g",
    expandedUncertainty: 0.02,
    uncertaintyUnit: "g",
    coverageProbability: "0.9545",
    tableKey: "pontos",
    rowIndex: 2,
  };
  const evaluate = (
    scopeLine: AccreditedScopeLineLike,
    service: { assetTypeId: number | null; methodRootId: number | null },
  ) =>
    evaluateScopeCompliance({
      scopeLines: [scopeLine],
      points: [point],
      atDate: AT_DATE,
      service,
    });

  it("a line without instrument type or method covers any of them", () => {
    expect(evaluate(line, { assetTypeId: 3, methodRootId: 9 }).status).toBe(
      "PASS",
    );
  });

  it("a line limited to an instrument type covers only that type", () => {
    const limited = { ...line, assetTypeId: 3 };
    expect(evaluate(limited, { assetTypeId: 3, methodRootId: 9 }).status).toBe(
      "PASS",
    );
    const other = evaluate(limited, { assetTypeId: 4, methodRootId: 9 });
    expect(other.status).toBe("OUT_OF_SCOPE");
    expect(other.findings[0]).toMatchObject({
      kind: "out_of_scope",
      tableKey: "pontos",
      rowIndex: 2,
    });
  });

  it("a line limited to methods covers only their lineage, and an empty list covers none", () => {
    expect(
      evaluate(
        { ...line, methodRootIds: [9, 11] },
        { assetTypeId: 3, methodRootId: 11 },
      ).status,
    ).toBe("PASS");
    expect(
      evaluate(
        { ...line, methodRootIds: [9] },
        { assetTypeId: 3, methodRootId: 12 },
      ).status,
    ).toBe("OUT_OF_SCOPE");
    expect(
      evaluate(
        { ...line, methodRootIds: [] },
        { assetTypeId: 3, methodRootId: 9 },
      ).status,
    ).toBe("OUT_OF_SCOPE");
  });
});

describe("evaluateScopeComplianceWithLines", () => {
  it("names the scope lines that covered a passing point, once each and sorted", () => {
    const temperatureLine: AccreditedScopeLineLike = {
      ...massLine,
      id: 7,
      quantityKind: "temperature",
      rangeMin: 0,
      rangeMax: 100,
      rangeUnit: "°C",
      cmcUnit: "°C",
      cmcA: 0.1,
    };
    const { result, matchedScopeLineIds } = evaluateScopeComplianceWithLines({
      scopeLines: [temperatureLine, massLine],
      points: [
        point({ expandedUncertainty: 0.02 }),
        point({ value: 200, expandedUncertainty: 0.02 }),
        point({
          value: 20,
          unit: "°C",
          expandedUncertainty: 0.2,
          uncertaintyUnit: "°C",
        }),
      ],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
    expect(matchedScopeLineIds).toEqual([1, 7]);
  });

  it("names no line for a point outside the scope or under the CMC", () => {
    const { matchedScopeLineIds } = evaluateScopeComplianceWithLines({
      scopeLines: [massLine],
      points: [point({ value: 900 }), point({ expandedUncertainty: 0.001 })],
      atDate: AT_DATE,
    });
    expect(matchedScopeLineIds).toEqual([]);
  });
});

describe("scope compliance compares exact decimals", () => {
  const line: AccreditedScopeLineLike = {
    id: 9,
    quantityKind: "mass",
    rangeMin: 0,
    rangeMax: 200,
    rangeUnit: "g",
    cmcType: "fixed",
    cmcA: 0.12,
    cmcB: null,
    cmcUnit: "mg",
    coverageFactor: 2,
  };
  const statusAt = (overrides: Partial<ScopeEvaluationPoint>) =>
    evaluateScopeCompliance({
      scopeLines: [line],
      points: [
        {
          value: "200",
          unit: "g",
          expandedUncertainty: "0.00012",
          uncertaintyUnit: "g",
          coverageProbability: "0.9545",
          ...overrides,
        },
      ],
      atDate: AT_DATE,
    }).status;

  it("passes U equal to the capability, in another unit", () => {
    expect(statusAt({})).toBe("PASS");
  });

  it("refuses U one unit in the last place below the capability, and passes one above", () => {
    expect(statusAt({ expandedUncertainty: "0.00011" })).toBe("U_BELOW_CMC");
    expect(statusAt({ expandedUncertainty: "0.00013" })).toBe("PASS");
  });

  it("compares U at the two digits the certificate prints", () => {
    expect(statusAt({ expandedUncertainty: "0.000115" })).toBe("PASS");
    expect(statusAt({ expandedUncertainty: "0.0001149" })).toBe("U_BELOW_CMC");
  });

  it("takes the range bounds exactly: 200 g is in, 200.000000000000000001 g is out", () => {
    expect(statusAt({ value: "200" })).toBe("PASS");
    expect(statusAt({ value: "200.000000000000000001" })).toBe("OUT_OF_SCOPE");
    expect(statusAt({ value: "200000", unit: "mg" })).toBe("PASS");
  });
});

describe("evaluateScopeCompliance — the edges mutation testing left unpinned", () => {
  const voltageLine: AccreditedScopeLineLike = {
    id: 20,
    quantityKind: "voltage",
    rangeMin: -1000,
    rangeMax: 1000,
    rangeUnit: "V",
    cmcType: "linear",
    cmcA: 0.001,
    cmcB: 0.0001,
    cmcUnit: "V",
  };

  it("takes |x| in a linear CMC, so a negative point is held to a + b·|x|", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [voltageLine],
      points: [
        point({
          value: -100,
          unit: "V",
          expandedUncertainty: 0.01,
          uncertaintyUnit: "V",
        }),
      ],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("U_BELOW_CMC");
    expect(result.findings[0]).toMatchObject({
      reportedU: "0.01",
      cmcValue: "0.011",
    });
  });

  it("ignores b on a fixed CMC", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [{ ...massLine, cmcB: 1 }],
      points: [point({ expandedUncertainty: 0.02 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
  });

  it("puts a point below the range out of scope", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [{ ...massLine, rangeMin: 10 }],
      points: [point({ value: 5 })],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("OUT_OF_SCOPE");
  });

  it("names the line with the smallest CMC when every matching line is above U, in either order", () => {
    const lower = { ...massLine, id: 8, cmcA: 0.015 };
    const higher = { ...massLine, id: 7, cmcA: 0.02 };
    for (const scopeLines of [
      [lower, higher],
      [higher, lower],
    ]) {
      const result = evaluateScopeCompliance({
        scopeLines,
        points: [point({ expandedUncertainty: 0.01 })],
        atDate: AT_DATE,
      });
      expect(result.findings[0]).toMatchObject({
        kind: "u_below_cmc",
        scopeLineId: 8,
        cmcValue: "0.015",
      });
    }
  });

  it("lists the lines that covered the points once each, in order", () => {
    const { matchedScopeLineIds } = evaluateScopeComplianceWithLines({
      scopeLines: [
        { ...massLine, id: 9, rangeMin: 200, rangeMax: 500 },
        { ...massLine, id: 3, rangeMin: 0, rangeMax: 199 },
      ],
      points: [point({ value: 300 }), point({ value: 100 })],
      atDate: AT_DATE,
    });
    expect(matchedScopeLineIds).toEqual([3, 9]);
  });

  it("applies a line limited to an instrument type when no service is given", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [{ ...massLine, assetTypeId: 5 }],
      points: [point({})],
      atDate: AT_DATE,
    });
    expect(result.status).toBe("PASS");
  });

  it("gives the reason a point could not be compared", () => {
    const result = evaluateScopeCompliance({
      scopeLines: [massLine],
      points: [
        point({ expandedUncertainty: null }),
        point({ coverageProbability: "0.99" }),
        point({ uncertaintyUnit: "kPa" }),
      ],
      atDate: AT_DATE,
    });
    expect(
      result.findings.map(({ reason, coveragePercent }) => ({
        reason,
        coveragePercent,
      })),
    ).toEqual([
      { reason: "no_uncertainty", coveragePercent: undefined },
      { reason: "coverage_probability", coveragePercent: "99" },
      { reason: "incompatible_unit", coveragePercent: undefined },
    ]);
  });
});
