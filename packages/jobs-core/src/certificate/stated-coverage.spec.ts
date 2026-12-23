import { describe, expect, it } from "vitest";
import type {
  CertificateJobData,
  MethodFormula,
} from "@calibra-facil/certificate-data";
import type { CoverageFactorOf } from "@calibra-facil/shared/decimal";

import {
  certificateResultSets,
  rowCoverageOf,
  withStatedCoverage,
  type CertificateResultsSource,
} from "./stated-coverage";
import {
  assetResolutionIn,
  pointOfRow,
  tableLabelOf,
  tableRowsOf,
} from "./point-labels";

const QUANTILES: Readonly<Record<string, string>> = {
  "0.95|5": "2.570581835636314",
  "0.95|Infinity": "1.959963984540054235524594430520552",
  "0.9545|8": "2.366419499743067783254442152733751",
  "0.9545|Infinity": "2.000002443899603898866069517828118",
};

const quantiles: CoverageFactorOf = (probability, degreesOfFreedom, rule) => {
  const whole = Math.floor(Number(degreesOfFreedom));
  if (rule === "truncated" && degreesOfFreedom !== "Infinity" && whole < 1) {
    return "below_one";
  }
  const taken =
    rule === "truncated" && degreesOfFreedom !== "Infinity"
      ? String(whole)
      : degreesOfFreedom;
  const known = QUANTILES[`${probability}|${taken}`];
  return known === undefined
    ? null
    : { coverageFactor: known, coverageDegreesOfFreedom: taken };
};

const POINT_TABLE: NonNullable<
  CertificateJobData["methodSnapshot"]["dataFields"]
>[number] = {
  key: "pontos",
  label: " Pontos de calibração ",
  type: "table",
  pointColumn: "ponto",
  columns: [{ key: "ponto", label: "Ponto", type: "number", unit: "g" }],
};

function rowFormula(
  outputKey: string,
  role: NonNullable<MethodFormula["reporting"]>["role"],
  tableKey = "pontos",
  phase?: "before" | "after",
): MethodFormula {
  return {
    outputKey,
    expression: outputKey,
    scope: { kind: "table_row", tableKey },
    reporting: { role, ...(phase ? { phase } : {}) },
  };
}

const BUDGET: MethodFormula[] = [
  rowFormula("erro", "primary_result"),
  rowFormula("u_c", "combined_standard_uncertainty"),
  rowFormula("k", "coverage_factor"),
  rowFormula("veff", "effective_degrees_of_freedom"),
  rowFormula("U", "expanded_uncertainty"),
];

const PROBABILITY = {
  kind: "probability",
  probability: "0.95",
  degreesOfFreedomRule: "truncated",
};

function job(
  results: Record<string, unknown>,
  options: {
    formulas?: MethodFormula[];
    measurementModels?: CertificateJobData["methodSnapshot"]["measurementModels"];
    coverage?: unknown;
    models?: unknown[];
  } = {},
): CertificateResultsSource {
  return {
    methodSnapshot: {
      methodId: 1,
      methodName: "Método",
      methodVersion: 1,
      dataFields: [POINT_TABLE],
      formulas: options.formulas ?? BUDGET,
      measurementModels: options.measurementModels ?? [],
    },
    data: { pontos: [{ ponto: "10" }, { ponto: "20" }] },
    results: {
      ...results,
      __compiledExecution: {
        coverage: options.coverage ?? PROBABILITY,
        measurementModelResults: options.models ?? [],
      },
    },
    assetSnapshot: null,
  };
}

function gapsOf(source: CertificateResultsSource) {
  const checked = withStatedCoverage(source, quantiles);
  return checked.ok ? [] : checked.gaps;
}

const TABLE = { tableKey: "pontos", tableLabel: "Pontos de calibração" };
const AT_FIRST = {
  ...TABLE,
  row: 0,
  point: { value: "10.0", unit: "g" },
  phase: null,
};

describe("the coverage each certificate row states", () => {
  it("states k and ν_eff for every row whose figures hold", () => {
    const checked = withStatedCoverage(
      job({
        erro: ["0.1", "0.2"],
        u_c: ["0.5", "0.5"],
        k: ["1.959963984540054235524594430520552", "2.570581835636314"],
        veff: ["Infinity", "5.4"],
        U: ["0.979981992270027117762297215260276", "1.285290917818157"],
      }),
      quantiles,
    );
    if (!checked.ok) throw new Error(JSON.stringify(checked.gaps));
    expect(checked.job.statedCoverage).toEqual({
      tables: [
        {
          tableKey: "pontos",
          phase: null,
          rows: [
            { coverageFactor: "1.96", effectiveDegreesOfFreedom: "∞" },
            { coverageFactor: "2.57", effectiveDegreesOfFreedom: "5" },
          ],
        },
      ],
    });
  });

  it("orders result sets by the method's tables, then before and after", () => {
    const formulas: MethodFormula[] = [
      ...["depois", "antes"].flatMap((name) =>
        [
          ["erro", "primary_result"],
          ["U", "expanded_uncertainty"],
        ].map(([key = "", role]) =>
          rowFormula(
            `${key}_${name}`,
            role === "primary_result"
              ? "primary_result"
              : "expanded_uncertainty",
            "pontos",
            name === "antes" ? "before" : "after",
          ),
        ),
      ),
      rowFormula("erro_x", "primary_result", "outra"),
      rowFormula("U_x", "expanded_uncertainty", "outra"),
      rowFormula("erro_y", "primary_result", "sem_campo"),
      rowFormula("U_y", "expanded_uncertainty", "sem_campo"),
      {
        ...rowFormula("U_z", "expanded_uncertainty", "fora"),
        reporting: {
          role: "expanded_uncertainty",
          includeInCertificate: false,
        },
      },
      {
        outputKey: "U_global",
        expression: "U_global",
        scope: { kind: "scalar" },
        reporting: { role: "expanded_uncertainty" },
      },
    ];
    const source = job({}, { formulas });
    source.methodSnapshot.dataFields = [
      { ...POINT_TABLE, key: "outra" },
      POINT_TABLE,
    ];
    expect(
      certificateResultSets(source).map((set) => [set.tableKey, set.phase]),
    ).toEqual([
      ["outra", null],
      ["pontos", "before"],
      ["pontos", "after"],
      ["sem_campo", null],
    ]);
  });

  it("names a role the result row does not declare, once per role", () => {
    expect(
      gapsOf(
        job(
          { erro: ["0.1"], U: ["1"] },
          { formulas: [BUDGET[0], BUDGET[4]].flatMap((item) => item ?? []) },
        ),
      ),
    ).toEqual([
      {
        gap: "result_role_undeclared",
        role: "combined_standard_uncertainty",
        ...TABLE,
      },
    ]);
    expect(
      gapsOf(
        job(
          { erro: ["0.1", "0.2"], u_c: ["0.5", "0.5"], U: ["1", "1"] },
          {
            formulas: [BUDGET[0], BUDGET[1], BUDGET[4]].flatMap(
              (item) => item ?? [],
            ),
          },
        ),
      ),
    ).toEqual([
      { gap: "result_role_undeclared", role: "coverage_factor", ...TABLE },
      {
        gap: "result_role_undeclared",
        role: "effective_degrees_of_freedom",
        ...TABLE,
      },
    ]);
  });

  it("refuses a row whose coverage was not recorded, once", () => {
    expect(
      gapsOf(
        job(
          { erro: ["0.1", "0.2"], u_c: ["0.5", "0.5"] },
          { coverage: { kind: "probability", probability: "0.95" } },
        ),
      ),
    ).toEqual([{ gap: "coverage_unrecorded" }]);
  });

  it("names the failed relation, the row and its point", () => {
    const one = (figures: Record<string, string | null>, coverage?: unknown) =>
      gapsOf(
        job(
          Object.fromEntries(
            Object.entries(figures).map(([key, value]) => [key, [value]]),
          ),
          { coverage },
        ),
      );
    const base = { erro: "0.1", u_c: "0.5", k: "2", veff: "Infinity", U: "1" };
    expect(one({ ...base, u_c: null })).toEqual([
      {
        gap: "result_role_uncomputed",
        role: "combined_standard_uncertainty",
        ...TABLE,
        row: 0,
        point: { value: "10.0", unit: "g" },
      },
    ]);
    expect(one({ ...base, U: "1.2" })).toEqual([
      {
        gap: "expanded_uncertainty_not_k_times_uc",
        ...AT_FIRST,
        expandedUncertainty: "1.2",
        coverageFactorTimesCombined: "1",
      },
    ]);
    expect(
      one(base, { kind: "factor", factor: "2.5", probability: "0.9545" }),
    ).toEqual([
      {
        gap: "coverage_factor_not_declared",
        ...AT_FIRST,
        coverageFactor: "2",
        declaredFactor: "2.5",
      },
    ]);
    expect(one({ ...base, k: "2.2", U: "1.1" })).toEqual([
      {
        gap: "coverage_factor_not_of_probability",
        ...AT_FIRST,
        coverageFactor: "2.20",
        expectedCoverageFactor: "1.96",
        probability: "0.95",
        effectiveDegreesOfFreedom: "∞",
      },
    ]);
    expect(
      one(
        { ...base, veff: "5.5" },
        { kind: "factor", factor: "2", probability: "0.95" },
      ),
    ).toEqual([
      {
        gap: "fixed_coverage_factor_too_small",
        ...AT_FIRST,
        coverageFactor: "2.00",
        requiredCoverageFactor: "2.57",
        probability: "0.95",
        effectiveDegreesOfFreedom: "5",
      },
    ]);
    expect(one({ ...base, veff: "0.5" })).toEqual([
      {
        gap: "degrees_of_freedom_below_one",
        ...AT_FIRST,
        effectiveDegreesOfFreedom: "0.5",
      },
    ]);
  });
});

const MODEL_ROW = {
  value: "0.1",
  combinedStandardUncertainty: "0.5",
  coverageFactor: "2",
  expandedUncertainty: "1",
  effectiveDegreesOfFreedom: "Infinity",
};

function modelJob(
  entry: Record<string, unknown>,
  result: Record<string, unknown> = MODEL_ROW,
): CertificateResultsSource {
  return job(
    {},
    {
      formulas: [],
      measurementModels: [
        {
          key: "e",
          label: "Erro",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: { role: "primary_result" },
        },
      ],
      models: [{ key: "e", result: [result], ...entry }],
    },
  );
}

const DOMINANT_DIAGNOSTIC = {
  code: "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
  params: { quantity: "d", distribution: "rectangular" },
};

function dominantEntry(
  taken: "distribution_factor" | "student_t",
  coverageFactor: string,
) {
  return {
    taken,
    distribution: "rectangular",
    probability: "0.9545",
    quantity: "d",
    share: "0.95",
    ratio: "0.2",
    coverageFactor,
    enlargedQuantities: [],
    studentT: {
      coverageFactor: "2",
      coverageDegreesOfFreedom: "Infinity",
      expandedUncertainty: "1",
    },
  };
}

describe("the coverage a measurement model recorded", () => {
  it("states the dominant distribution's own factor when the model took it", () => {
    const checked = withStatedCoverage(
      modelJob({
        dominantDistribution: [dominantEntry("distribution_factor", "1.6973")],
      }),
      quantiles,
    );
    if (!checked.ok) throw new Error(JSON.stringify(checked.gaps));
    expect(checked.job.statedCoverage?.tables[0]?.rows).toEqual([
      {
        coverageFactor: "2.00",
        effectiveDegreesOfFreedom: null,
        dominantDistribution: "rectangular",
      },
    ]);
  });

  it.each([
    { covering: "1.6973", kept: { dominantKeptStudent: "rectangular" } },
    { covering: "2.4", kept: {} },
  ])(
    "states Student's t at the model's probability, and that it covers more only where it does: covering factor $covering",
    ({ covering, kept }) => {
      const checked = withStatedCoverage(
        modelJob(
          {
            degreesOfFreedomRule: "truncated",
            dominantDistribution: [dominantEntry("student_t", covering)],
          },
          {
            ...MODEL_ROW,
            coverageProbability: "0.9545",
            coverageFactor: "2.000002443899603898866069517828118",
            expandedUncertainty: "1.000001221949801949433034758914059",
            diagnostics: [DOMINANT_DIAGNOSTIC],
          },
        ),
        quantiles,
      );
      if (!checked.ok) throw new Error(JSON.stringify(checked.gaps));
      expect(checked.job.statedCoverage?.tables[0]?.rows).toEqual([
        {
          coverageFactor: "2.00",
          effectiveDegreesOfFreedom: "∞",
          ...kept,
        },
      ]);
    },
  );

  it("reads each dominant distribution a diagnostic can name", () => {
    for (const distribution of ["triangular", "uShaped"]) {
      expect(
        gapsOf(
          modelJob(
            { coverageFactorProbability: "0.9545" },
            {
              ...MODEL_ROW,
              diagnostics: [
                null,
                "noise",
                { code: "OTHER", params: { quantity: "z", distribution } },
                { code: DOMINANT_DIAGNOSTIC.code, params: "x" },
                {
                  code: DOMINANT_DIAGNOSTIC.code,
                  params: { quantity: 1, distribution },
                },
                {
                  code: DOMINANT_DIAGNOSTIC.code,
                  params: { quantity: "n", distribution: "normal" },
                },
                {
                  code: DOMINANT_DIAGNOSTIC.code,
                  params: { quantity: "d", distribution },
                },
              ],
            },
          ),
        ),
      ).toEqual([
        {
          gap: "fixed_coverage_factor_not_normal",
          ...AT_FIRST,
          coverageFactor: "2.00",
          probability: "0.9545",
          quantity: "d",
          distribution,
        },
      ]);
    }
  });

  it("refuses a row whose model recorded no rule, no probability or no row", () => {
    expect(
      gapsOf(modelJob({}, { ...MODEL_ROW, coverageProbability: "0.9545" })),
    ).toEqual([{ gap: "coverage_unrecorded" }]);
    expect(gapsOf(modelJob({}))).toEqual([{ gap: "coverage_unrecorded" }]);
    expect(
      gapsOf(
        job(
          {},
          {
            formulas: [],
            measurementModels: [
              {
                key: "e",
                scope: { kind: "table_row", tableKey: "pontos" },
                reporting: { role: "primary_result" },
              },
            ],
            models: [],
          },
        ),
      ),
    ).toEqual([]);
  });
});

describe("the coverage read for one row", () => {
  it("is the model's, found by its key, from a list or a single result", () => {
    const set = certificateResultSets(modelJob({}))[0];
    if (!set) throw new Error("no set");
    const withRule = (rule: string, result: unknown) =>
      rowCoverageOf(
        job(
          {},
          {
            formulas: [],
            measurementModels: modelJob({}).methodSnapshot.measurementModels,
            models: [
              {
                key: "outro",
                result: [MODEL_ROW],
                coverageFactorProbability: "0.99",
              },
              { key: "e", result, degreesOfFreedomRule: rule },
            ],
          },
        ),
        set,
        0,
      );
    const row = { ...MODEL_ROW, coverageProbability: "0.9545" };
    expect(withRule("fractional", [row])).toEqual({
      kind: "probability",
      probability: "0.9545",
      degreesOfFreedomRule: "fractional",
    });
    expect(withRule("truncated", row)).toEqual({
      kind: "probability",
      probability: "0.9545",
      degreesOfFreedomRule: "truncated",
    });
    expect(withRule("other", [row])).toBeNull();
    expect(rowCoverageOf(modelJob({}), set, 5)).toBeNull();
    expect(
      rowCoverageOf(job({}, { formulas: [], models: [] }), set, 0),
    ).toBeNull();
  });

  it("is the method's declaration for a formula result", () => {
    const set = certificateResultSets(job({}))[0];
    if (!set) throw new Error("no set");
    expect(rowCoverageOf(job({}), { ...set, outputs: {} }, 0)).toEqual(
      PROBABILITY,
    );
  });
});

describe("result sets the coverage is not checked on", () => {
  it("skips a set whose value is ambiguous or absent", () => {
    const ambiguous = withStatedCoverage(
      job(
        { erro: ["0.1"], outro: ["0.2"], u_c: ["0.5"], U: ["1"] },
        {
          formulas: [...BUDGET, rowFormula("outro", "primary_result")],
        },
      ),
      quantiles,
    );
    const valueless = withStatedCoverage(
      job(
        { u_c: ["0.5"], U: ["1"] },
        {
          formulas: BUDGET.filter(
            (formula) => formula.reporting?.role !== "primary_result",
          ),
        },
      ),
      quantiles,
    );
    for (const checked of [ambiguous, valueless]) {
      if (!checked.ok) throw new Error(JSON.stringify(checked.gaps));
      expect(checked.job.statedCoverage?.tables).toEqual([
        { tableKey: "pontos", phase: null, rows: [] },
      ]);
    }
  });

  it("orders a set with no phase after the phased sets of its table", () => {
    const formulas: MethodFormula[] = [
      rowFormula("erro", "primary_result"),
      rowFormula("U", "expanded_uncertainty"),
      rowFormula("erro_antes", "primary_result", "pontos", "before"),
      rowFormula("U_antes", "expanded_uncertainty", "pontos", "before"),
    ];
    expect(
      certificateResultSets(job({}, { formulas })).map((set) => set.phase),
    ).toEqual(["before", null]);
  });
});

describe("a point is named by its table and printed at its resolution", () => {
  const base: CertificateResultsSource = job({});

  it("labels a table by its trimmed label, or its key", () => {
    expect(tableLabelOf(base, "pontos")).toBe("Pontos de calibração");
    expect(tableLabelOf(base, "outra")).toBe("outra");
    expect(
      tableLabelOf(
        {
          ...base,
          methodSnapshot: {
            ...base.methodSnapshot,
            dataFields: [{ ...POINT_TABLE, label: "  " }],
          },
        },
        "pontos",
      ),
    ).toBe("pontos");
    expect(
      tableLabelOf(
        {
          ...base,
          methodSnapshot: { ...base.methodSnapshot, dataFields: undefined },
        },
        "pontos",
      ),
    ).toBe("pontos");
  });

  it("reads rows only from a table", () => {
    expect(tableRowsOf(base, "pontos")).toHaveLength(2);
    expect(tableRowsOf({ ...base, data: { pontos: "x" } }, "pontos")).toEqual(
      [],
    );
    expect(tableRowsOf({ ...base, data: null }, "pontos")).toEqual([]);
  });

  it("takes the instrument's resolution in the point's unit", () => {
    const withAsset = (
      specifications: Record<string, unknown> | null,
      baseMeasurementUnit?: "g" | "kg",
    ): CertificateResultsSource => ({
      ...base,
      assetSnapshot: {
        assetId: 1,
        assetTypeId: 1,
        assetTypeName: "Balança",
        assetTypeSlug: "balanca",
        ...(baseMeasurementUnit ? { baseMeasurementUnit } : {}),
        name: "Balança",
        tag: "B-1",
        serialNumber: "1",
        manufacturer: null,
        model: null,
        specifications,
        capturedAt: "2026-01-01",
      },
    });
    expect(assetResolutionIn(withAsset({ resolution: 0.1 }), "g")).toBe(0.1);
    expect(
      assetResolutionIn(
        withAsset({ resolution: 0.1, resolutionUnit: "g" }),
        "g",
      ),
    ).toBe(0.1);
    expect(
      assetResolutionIn(
        withAsset({ resolution: "0.1", resolutionUnit: "°C" }),
        "°F",
      ),
    ).toBe("0.18");
    expect(assetResolutionIn(withAsset({ resolution: "x" }), "g")).toBeNull();
    expect(assetResolutionIn(withAsset({ resolution: {} }), "g")).toBeNull();
    expect(assetResolutionIn(withAsset(null), "g")).toBeNull();
    expect(
      assetResolutionIn(
        withAsset({ resolution: "0.1", resolutionUnit: "g" }),
        "mg",
      ),
    ).toBe("100");
    expect(
      assetResolutionIn(
        withAsset({ resolution: "0.1", resolutionUnit: 5 }, "kg"),
        "g",
      ),
    ).toBe("100");
    expect(
      assetResolutionIn(
        withAsset({ resolution: "0.1", resolutionUnit: "g" }),
        "g",
      ),
    ).toBe("0.1");
    expect(assetResolutionIn(withAsset({ resolution: "0.1" }), "g")).toBe(
      "0.1",
    );
    expect(
      assetResolutionIn(
        withAsset({ resolution: "0.1", resolutionUnit: "g" }),
        null,
      ),
    ).toBe("0.1");
    expect(
      pointOfRow(
        withAsset({ resolution: "0.01", resolutionUnit: "g" }),
        "pontos",
        1,
        null,
      ),
    ).toEqual({ value: "20.00", unit: "g" });
  });
});
