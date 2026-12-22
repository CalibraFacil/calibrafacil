import { describe, expect, it } from "vitest";
import type {
  BudgetEntry,
  ModelInput,
  ModelResult,
} from "@calibra-facil/math-engine";
import type { DecisionRule } from "@calibra-facil/shared/decision-rule";
import { toExactDecimal } from "@calibra-facil/shared/decimal";
import {
  recordedResultSource,
  type ReportedResultSet,
} from "@calibra-facil/shared/measurement-report";

import {
  compileMethodDraft,
  conformanceProbability,
  decimalOf,
  declaresToleranceLimits,
  evaluateConformity,
  executeCompiledMethod,
  riskAtAcceptanceLimit,
  rowDistribution,
  statedResult,
  writtenFigureOf,
  type MethodDiagnostic,
  type MethodDraft,
  type MethodFormula,
  type MethodMeasurementModel,
} from "../src";
import { degreesOfFreedomDiagnostics } from "../src/degrees-of-freedom";
import { engine, validDraft } from "./support";

const readings: MethodDraft["inputs"] = [
  { kind: "scalar", key: "l1", label: "Leitura 1", required: true },
  { kind: "scalar", key: "l2", label: "Leitura 2", required: true },
  { kind: "scalar", key: "l3", label: "Leitura 3", required: true },
  { kind: "scalar", key: "u_ref", label: "u do padrão", required: true },
  { kind: "scalar", key: "d", label: "Resolução", required: true },
];

const VARIANCE_FORMULAS: MethodFormula[] = [
  {
    required: true,
    key: "m",
    label: "Média",
    expression: "(l1 + l2 + l3) / 3",
    reporting: { role: "mean_indication" },
  },
  {
    required: true,
    key: "var_rep",
    label: "variância de repetibilidade",
    expression: "((l1 - m) ^ 2 + (l2 - m) ^ 2 + (l3 - m) ^ 2) / 6",
  },
  {
    required: true,
    key: "var_c",
    label: "variância combinada",
    expression: "var_rep + (d ^ 2) / 12 + u_ref ^ 2",
  },
  {
    required: true,
    key: "veff",
    label: "ν efetivo",
    expression: "(var_c ^ 2) / ((var_rep ^ 2) / 2)",
    reporting: { role: "effective_degrees_of_freedom" },
  },
];

function budget(
  coverage: MethodDraft["coverage"],
  k: string,
  acceptanceCriteria: MethodDraft["acceptanceCriteria"] = [],
): MethodDraft {
  return validDraft({
    inputs: readings,
    formulas: [
      ...VARIANCE_FORMULAS,
      {
        required: true,
        key: "k",
        label: "k",
        expression: k,
        reporting: { role: "coverage_factor" },
      },
      {
        required: true,
        key: "U",
        label: "U",
        expression: "k * sqrt(var_c)",
        reporting: { role: "expanded_uncertainty" },
      },
    ],
    ...(coverage ? { coverage } : {}),
    acceptanceCriteria,
    previewScenarios: [],
  });
}

const PROBABILITY: NonNullable<MethodDraft["coverage"]> = {
  kind: "probability",
  probability: "0.9545",
  degreesOfFreedomRule: "truncated",
};

const FACTOR: NonNullable<MethodDraft["coverage"]> = {
  kind: "factor",
  factor: "2",
  probability: "0.9545",
};

const INPUTS = { l1: "1502", l2: "1501", l3: "1503", u_ref: "0.5", d: "1" };

function diagnosed(draft: MethodDraft, code: string) {
  return compileMethodDraft(draft, { engine })
    .diagnostics.filter((item) => item.code === code)
    .map((item: MethodDiagnostic) => ({
      path: item.path,
      details: item.details,
    }));
}

describe("each coverage diagnostic points at the place the editor shows it", () => {
  it("names the formula that writes the probability as a literal, and what it wrote", () => {
    expect(
      diagnosed(
        budget(PROBABILITY, "student_t_inverse_2t(0.0455, veff)"),
        "METHOD_COVERAGE_NOT_READ",
      ),
    ).toEqual([
      {
        path: "formulas.k",
        details: { kind: "probability", written: "0.0455" },
      },
      { path: "coverage", details: { kind: "probability", written: "" } },
    ]);
  });

  it("names the formula that takes a t quantile under a fixed factor", () => {
    expect(
      diagnosed(
        budget(
          FACTOR,
          "coverage_factor + 0 * student_t_inverse_2t(1 - coverage_probability, veff)",
        ),
        "METHOD_COVERAGE_NOT_READ",
      ),
    ).toEqual([
      {
        path: "formulas.k",
        details: { kind: "factor", written: "1 - coverage_probability" },
      },
    ]);
  });

  it("refuses a declared coverage no formula reads, and accepts one an acceptance criterion reads", () => {
    expect(diagnosed(budget(FACTOR, "2"), "METHOD_COVERAGE_NOT_READ")).toEqual([
      { path: "coverage", details: { kind: "factor", written: "" } },
    ]);
    expect(
      diagnosed(
        budget(FACTOR, "2", [
          {
            key: "k_ok",
            label: "k declarado",
            expression: "coverage_factor >= 2",
            severity: "warning",
            message: "k",
          },
        ]),
        "METHOD_COVERAGE_NOT_READ",
      ),
    ).toEqual([]);
  });

  it("puts the missing declaration and the rule problems on the coverage fields", () => {
    expect(
      diagnosed(budget(undefined, "2"), "METHOD_COVERAGE_UNDECLARED"),
    ).toEqual([{ path: "coverage", details: undefined }]);
    expect(
      diagnosed(
        budget(
          { kind: "probability", probability: "0.9545" },
          "student_t_inverse_2t(1 - coverage_probability, veff)",
        ),
        "METHOD_COVERAGE_DEGREES_OF_FREEDOM_RULE_MISSING",
      ),
    ).toEqual([{ path: "coverage.degreesOfFreedomRule", details: undefined }]);
    expect(
      diagnosed(
        budget(
          { ...PROBABILITY, degreesOfFreedomRule: "fractional" },
          "student_t_inverse_2t(1 - coverage_probability, veff)",
        ),
        "METHOD_COVERAGE_FRACTIONAL_RULE_IN_FORMULA",
      ),
    ).toEqual([{ path: "coverage.degreesOfFreedomRule", details: undefined }]);
  });

  it("names the reserved name a key takes, and the normal factor read without a probability", () => {
    const taken = validDraft({
      ...budget(
        PROBABILITY,
        "student_t_inverse_2t(1 - coverage_probability, veff)",
      ),
      inputs: [
        ...readings,
        { kind: "scalar", key: "coverage_factor", label: "k", required: true },
      ],
    });
    expect(diagnosed(taken, "METHOD_COVERAGE_NAME_TAKEN")).toEqual([
      { path: "coverage", details: { name: "coverage_factor" } },
    ]);
    expect(
      diagnosed(
        budget(FACTOR, "coverage_factor + 0 * normal_coverage_factor"),
        "METHOD_NORMAL_COVERAGE_WITHOUT_PROBABILITY",
      ),
    ).toEqual([
      { path: "coverage", details: { name: "normal_coverage_factor" } },
    ]);
  });

  it("refuses the normal factor with no coverage, and does not count it as reading a fixed factor", () => {
    expect(
      diagnosed(
        budget(undefined, "normal_coverage_factor"),
        "METHOD_NORMAL_COVERAGE_WITHOUT_PROBABILITY",
      ),
    ).toEqual([
      { path: "coverage", details: { name: "normal_coverage_factor" } },
    ]);
    expect(
      diagnosed(
        budget(FACTOR, "2 + 0 * normal_coverage_factor"),
        "METHOD_COVERAGE_NOT_READ",
      ),
    ).toEqual([{ path: "coverage", details: { kind: "factor", written: "" } }]);
  });

  it("puts a method's fixed factor below the normal one on the coverage", () => {
    expect(
      diagnosed(
        budget(
          { kind: "factor", factor: "2", probability: "0.99" },
          "coverage_factor",
        ),
        "METHOD_COVERAGE_FACTOR_BELOW_NORMAL",
      ),
    ).toEqual([
      {
        path: "coverage",
        details: { factor: "2.00", normalFactor: "2.58", probability: "0.99" },
      },
    ]);
  });

  it("binds the normal factor of the declared probability, which counts as reading the coverage", () => {
    const compiled = compileMethodDraft(
      budget(PROBABILITY, "normal_coverage_factor"),
      { engine },
    );
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
    const outputs = executeCompiledMethod(
      compiled.method,
      { inputs: INPUTS },
      { engine },
    ).outputs;
    expect(String(outputs.k)).toMatch(/^2\.0000024438996/);
  });
});

describe("a measurement model's fixed factor is held to the normal factor of its probability", () => {
  it("refuses a factor below it on the model's own field", () => {
    const model: MethodMeasurementModel = {
      key: "e",
      label: "Erro",
      measurand: "E",
      expression: "s",
      coverageFactor: "2",
      coverageFactorProbability: "0.99",
      quantities: [
        {
          symbol: "s",
          source: { kind: "constant", value: 0 },
          uncertainty: { kind: "standard", standardUncertainty: "0.1" },
        },
      ],
    };
    const draft: MethodDraft = {
      id: "model_factor",
      version: 1,
      status: "draft",
      name: "Model factor",
      inputs: [],
      formulas: [],
      measurementModels: [model],
      acceptanceCriteria: [],
      previewScenarios: [],
      metadata: {},
    };
    expect(diagnosed(draft, "METHOD_COVERAGE_FACTOR_BELOW_NORMAL")).toEqual([
      {
        path: "measurementModels.e.coverageFactor",
        details: { factor: "2.00", normalFactor: "2.58", probability: "0.99" },
      },
    ]);
  });
});

function tree(formula: string) {
  return engine.checkFormula({ formula }).tree;
}

function truncatedThroughRounding(
  formulas: ReadonlyArray<{ key: string; formula: string; rounded?: string[] }>,
) {
  return degreesOfFreedomDiagnostics(
    formulas.map((item) => ({
      key: item.key,
      tree: tree(item.formula),
      roundedNames: new Set(item.rounded ?? []),
    })),
  ).map((item) => [item.path, item.details?.function]);
}

describe("an integer taken from a rounded value is flagged", () => {
  it("flags every rounded function", () => {
    for (const rounded of [
      "sqrt(x)",
      "exp(x)",
      "log(x)",
      "log10(x)",
      "sin(x)",
      "cos(x)",
      "tan(x)",
      "asin(x)",
      "acos(x)",
      "atan(x)",
      "pi()",
      "student_t_inverse_2t(0.05, x)",
    ]) {
      expect(
        truncatedThroughRounding([{ key: "n", formula: `floor(${rounded})` }]),
      ).toEqual([["formulas.n", "floor"]]);
    }
  });

  it("flags floor, ceil, round and the t quantile's degrees of freedom", () => {
    expect(
      truncatedThroughRounding([
        { key: "a", formula: "ceil(sqrt(x))" },
        { key: "b", formula: "round(sqrt(x))" },
        { key: "c", formula: "student_t_inverse_2t(0.05, sqrt(x))" },
      ]),
    ).toEqual([
      ["formulas.a", "ceil"],
      ["formulas.b", "round"],
      ["formulas.c", "student_t_inverse_2t"],
    ]);
  });

  it("treats only an integer power as exact", () => {
    expect(
      truncatedThroughRounding([
        { key: "a", formula: "floor(x ^ 2)" },
        { key: "b", formula: "floor(x ^ -2)" },
        { key: "c", formula: "floor(x ^ 12)" },
        { key: "d", formula: "floor(abs(x))" },
      ]),
    ).toEqual([]);
    expect(
      truncatedThroughRounding([
        { key: "a", formula: "floor(x ^ 0.5)" },
        { key: "b", formula: "floor(x ^ 1.5)" },
        { key: "c", formula: "floor(x ^ y)" },
      ]),
    ).toEqual([
      ["formulas.a", "floor"],
      ["formulas.b", "floor"],
      ["formulas.c", "floor"],
    ]);
  });

  it("follows negation, sums, any argument of a call and names a rounded input", () => {
    expect(
      truncatedThroughRounding([
        { key: "a", formula: "floor(-sqrt(x))" },
        { key: "b", formula: "-floor(sqrt(x))" },
        { key: "c", formula: "1 + floor(sqrt(x))" },
        { key: "d", formula: "floor(max(sqrt(x), 1))" },
        { key: "e", formula: "floor(r)", rounded: ["r"] },
      ]),
    ).toEqual([
      ["formulas.a", "floor"],
      ["formulas.b", "floor"],
      ["formulas.c", "floor"],
      ["formulas.d", "floor"],
      ["formulas.e", "floor"],
    ]);
  });

  it("follows a chain of formulas in any order", () => {
    expect(
      truncatedThroughRounding([
        { key: "c", formula: "floor(b)" },
        { key: "b", formula: "a * 2" },
        { key: "a", formula: "sqrt(x)" },
      ]),
    ).toEqual([["formulas.c", "floor"]]);
  });
});

function constantQuantity(symbol: string) {
  return {
    symbol,
    source: { kind: "constant" as const, value: 1 },
    uncertainty: { kind: "standard" as const, standardUncertainty: "0.1" },
  };
}

function statedModelResult(): ModelResult {
  const compiled = compileMethodDraft(
    {
      id: "stated",
      version: 1,
      status: "draft",
      name: "Stated",
      inputs: [],
      formulas: [],
      measurementModels: [
        {
          key: "e",
          label: "e",
          measurand: "E",
          expression: "x + 2 * y + z",
          coverageFactor: "2",
          coverageFactorProbability: "0.9545",
          quantities: [
            constantQuantity("x"),
            constantQuantity("y"),
            constantQuantity("z"),
          ],
        },
      ],
      acceptanceCriteria: [],
      previewScenarios: [],
      metadata: {},
    },
    { engine },
  );
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const [entry] = executeCompiledMethod(
    compiled.method,
    { inputs: {} },
    { engine },
  ).measurementModelResults;
  const result = entry?.result;
  if (!result || Array.isArray(result)) throw new Error("no scalar result");
  return result;
}

const STATED_REQUEST: ModelInput = {
  formula: "x + 2 * y + z",
  quantities: {},
  coverageFactor: "2",
  relationships: [{ kind: "correlation", between: ["x", "y"], value: 0.5 }],
};

describe("a result stated by its influences", () => {
  const result = statedModelResult();
  const relabel = (labels: Record<string, BudgetEntry["metadata"]>) => ({
    ...result,
    budget: result.budget.map((entry) => ({
      ...entry,
      metadata: labels[entry.symbol],
    })),
  });

  it("keeps a unit and a label as metadata, and no metadata when there is neither", () => {
    const stated = statedResult(
      {
        ...result,
        budget: result.budget.map((entry) =>
          entry.symbol === "x"
            ? { ...entry, unit: "g", metadata: { label: "Padrão" } }
            : entry.symbol === "z"
              ? { ...entry, metadata: { label: true } }
              : entry,
        ),
      },
      STATED_REQUEST,
    );
    expect(
      stated.influences.map((item) => [item.symbol, item.metadata]),
    ).toEqual([
      ["x", { unit: "g", label: "Padrão" }],
      ["y", undefined],
      ["z", undefined],
    ]);
    expect(stated.relationships).toEqual([
      { kind: "correlation", between: ["x", "y"], value: "0.5" },
    ]);
  });

  it("fingerprints the numbers, not the labels", () => {
    const labelled = statedResult(
      relabel({ x: { label: "A" } }),
      STATED_REQUEST,
    );
    const relabelled = statedResult(
      relabel({ x: { label: "B" } }),
      STATED_REQUEST,
    );
    const [first, second] = result.budget;
    if (!first || !second) throw new Error("no budget");
    const moved = statedResult(
      { ...result, value: second.variance },
      STATED_REQUEST,
    );
    const reweighed = statedResult(
      {
        ...result,
        budget: result.budget.map((entry) =>
          entry.symbol === "x"
            ? { ...entry, variance: second.sensitivity }
            : entry,
        ),
      },
      STATED_REQUEST,
    );
    expect(relabelled.fingerprint).toBe(labelled.fingerprint);
    expect(reweighed.fingerprint).not.toBe(labelled.fingerprint);
    expect(moved.fingerprint).not.toBe(labelled.fingerprint);
    expect(first.symbol).toBe("x");
  });
});

describe("the method's decimal readers", () => {
  it("canonicalize a decimal and keep a written figure as written", () => {
    expect(decimalOf("1.50")).toBe("1.5");
    expect(decimalOf("x")).toBeNull();
    expect(writtenFigureOf("1.50")).toBe("1.50");
    expect(writtenFigureOf("x")).toBeNull();
    expect(writtenFigureOf({})).toBeNull();
  });
});

const EXPANDED_FROM_MODEL: ReportedResultSet = {
  tableKey: null,
  phase: null,
  outputs: {
    expanded_uncertainty: {
      role: "expanded_uncertainty",
      key: "e",
      label: "e",
      unit: null,
      includeInCertificate: true,
      source: { kind: "model", field: "expandedUncertainty" },
    },
  },
  ambiguous: [],
};

function modelSource(entry: Record<string, unknown>) {
  return recordedResultSource({
    __compiledExecution: { measurementModelResults: [{ key: "e", ...entry }] },
  });
}

describe("the distribution a conformity probability is taken from", () => {
  it("is none when the model or its row is missing", () => {
    expect(
      rowDistribution(EXPANDED_FROM_MODEL, recordedResultSource({}), 0, null),
    ).toBeNull();
    expect(
      rowDistribution(
        EXPANDED_FROM_MODEL,
        modelSource({ result: {} }),
        1,
        null,
      ),
    ).toBeNull();
  });

  it("is the recorded dominant distribution first", () => {
    expect(
      rowDistribution(
        EXPANDED_FROM_MODEL,
        modelSource({
          result: { effectiveDegreesOfFreedom: "12" },
          dominantDistribution: {
            distribution: "rectangular",
            probability: "0.9545",
            quantity: "d",
            share: "0.9",
            ratio: "3",
            studentT: {
              coverageFactor: "2.2",
              coverageDegreesOfFreedom: "12",
              expandedUncertainty: "1",
            },
          },
        }),
        0,
        null,
      ),
    ).toEqual({ kind: "rectangular", quantity: "d" });
  });

  it("is the first well-formed dominance diagnostic of the row", () => {
    for (const distribution of ["rectangular", "triangular", "uShaped"]) {
      expect(
        rowDistribution(
          EXPANDED_FROM_MODEL,
          modelSource({
            result: {
              effectiveDegreesOfFreedom: "12",
              diagnostics: [
                null,
                "noise",
                { code: "OTHER", params: { quantity: "a" } },
                { code: "OTHER", params: { quantity: "z", distribution } },
                {
                  code: "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
                  params: "x",
                },
                {
                  code: "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
                  params: { quantity: 1, distribution },
                },
                {
                  code: "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
                  params: { quantity: "n", distribution: "normal" },
                },
                {
                  code: "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
                  params: { quantity: "d", distribution },
                },
              ],
            },
          }),
          0,
          null,
        ),
      ).toEqual({ kind: distribution, quantity: "d" });
    }
  });

  it("is Student's t at the stated degrees of freedom, or at the truncated ν_eff", () => {
    const at = (result: Record<string, unknown>) =>
      rowDistribution(EXPANDED_FROM_MODEL, modelSource({ result }), 0, null);
    expect(
      at({ coverageDegreesOfFreedom: "12.7", effectiveDegreesOfFreedom: "3" }),
    ).toEqual({ kind: "student_t", degreesOfFreedom: "12.7" });
    expect(at({ effectiveDegreesOfFreedom: "12.7" })).toEqual({
      kind: "student_t",
      degreesOfFreedom: "12",
    });
    expect(at({ effectiveDegreesOfFreedom: "1" })).toEqual({
      kind: "student_t",
      degreesOfFreedom: "1",
    });
    expect(at({ effectiveDegreesOfFreedom: "Infinity" })).toEqual({
      kind: "student_t",
      degreesOfFreedom: "Infinity",
    });
    expect(at({ effectiveDegreesOfFreedom: "0.5" })).toBeNull();
    expect(at({ effectiveDegreesOfFreedom: "x" })).toBeNull();
  });

  it("is read from the model the expanded uncertainty names", () => {
    expect(
      rowDistribution(
        EXPANDED_FROM_MODEL,
        recordedResultSource({
          __compiledExecution: {
            measurementModelResults: [
              { key: "outro", result: { effectiveDegreesOfFreedom: "3" } },
              { key: "e", result: { effectiveDegreesOfFreedom: "12" } },
            ],
          },
        }),
        0,
        null,
      ),
    ).toEqual({ kind: "student_t", degreesOfFreedom: "12" });
  });

  it("is Student's t at the formula's truncated ν_eff, or none below one", () => {
    const formulaSet: ReportedResultSet = {
      ...EXPANDED_FROM_MODEL,
      outputs: {},
    };
    const source = recordedResultSource({});
    expect(rowDistribution(formulaSet, source, 0, "12.7")).toEqual({
      kind: "student_t",
      degreesOfFreedom: "12",
    });
    expect(rowDistribution(formulaSet, source, 0, "0.5")).toBeNull();
  });
});

const NORMAL = { kind: "student_t", degreesOfFreedom: "Infinity" } as const;

describe("a conformity probability needs a value and a positive uncertainty", () => {
  it("is none without them", () => {
    const input = {
      value: "1",
      lowerLimit: "0",
      upperLimit: "2",
      combinedStandardUncertainty: "0.5",
      distribution: NORMAL,
    };
    expect(conformanceProbability(engine, { ...input, value: "x" })).toBeNull();
    for (const u of ["0", "-1", "x"]) {
      expect(
        conformanceProbability(engine, {
          ...input,
          combinedStandardUncertainty: u,
        }),
      ).toBeNull();
    }
    expect(
      conformanceProbability(engine, { ...input, upperLimit: "x" }),
    ).toBeNull();
    expect(
      conformanceProbability(engine, { ...input, lowerLimit: "x" }),
    ).toBeNull();
    expect(
      conformanceProbability(engine, {
        ...input,
        distribution: { kind: "student_t", degreesOfFreedom: "x" },
      }),
    ).toBeNull();
    const one = toExactDecimal("1");
    if (one === null) throw new Error("1");
    const risk = {
      multiplier: one,
      expandedUncertainty: "1",
      combinedStandardUncertainty: "0.5",
      distribution: NORMAL,
    };
    expect(
      riskAtAcceptanceLimit(engine, { ...risk, expandedUncertainty: "x" }),
    ).toBeNull();
    for (const u of ["0", "-1", "x"]) {
      expect(
        riskAtAcceptanceLimit(engine, {
          ...risk,
          combinedStandardUncertainty: u,
        }),
      ).toBeNull();
    }
  });

  it("takes a one-sided bounded distribution from its one limit", () => {
    const pc = conformanceProbability(engine, {
      value: "0",
      lowerLimit: "-1",
      upperLimit: null,
      combinedStandardUncertainty: "1",
      distribution: { kind: "rectangular", quantity: "d" },
    });
    expect(Number(pc)).toBeCloseTo(0.5 + 0.5 / Math.sqrt(3), 12);
  });
});

function formulaMethod(roles: Record<string, string>, tableKey?: string) {
  return {
    formulas: Object.entries(roles).map(([outputKey, role]) => ({
      outputKey,
      ...(tableKey
        ? { scope: { kind: "table_row", tableKey } }
        : { scope: { kind: "global" } }),
      reporting: { role },
    })),
  };
}

const GUARDED: DecisionRule = {
  kind: "guarded_acceptance",
  guardBand: { basis: "ilac_g8", multiplier: "1.5" },
  specification: "EMT",
  conformanceProbabilityOnCertificate: false,
};

function two(veff: string[]) {
  return {
    erro: ["0", "0"],
    u_c: ["0.1", "0.1"],
    U: ["0.2", "0.2"],
    veff,
    emt: ["1", "1"],
  };
}

describe("the conformity record", () => {
  it("evaluates only the result sets that declare a limit, and only rows with a value", () => {
    const record = evaluateConformity({
      engine,
      rule: GUARDED,
      method: {
        formulas: [
          ...formulaMethod(
            {
              erro: "primary_result",
              u_c: "combined_standard_uncertainty",
              veff: "effective_degrees_of_freedom",
              emt: "tolerance_upper_limit",
            },
            "pontos",
          ).formulas,
          ...formulaMethod({ outro: "primary_result" }, "sem_limite").formulas,
        ],
      },
      results: {
        erro: ["0.1", null, "x"],
        u_c: ["0.1", "0.1", "0.1"],
        veff: ["Infinity", "Infinity", "Infinity"],
        emt: ["0.5", "0.5", "0.5"],
      },
    });
    expect(record.risk).toBe("false_accept");
    expect(record.tables.map((table) => table.tableKey)).toEqual(["pontos"]);
    const points = record.tables[0]?.points ?? [];
    expect(
      points.map((point) => [
        point.row,
        point.lowerLimit,
        point.upperLimit,
        point.margin,
      ]),
    ).toEqual([
      [0, null, "0.5", "0.4"],
      [2, null, "0.5", null],
    ]);
    expect(points[0]?.conformanceProbability).not.toBeNull();
    expect(points[0]?.decisionRisk).toBeNull();
    expect(record.claimHolds).toBe(false);
  });

  it("states no probability or risk without a combined uncertainty, and a lower limit as declared", () => {
    const record = evaluateConformity({
      engine,
      rule: GUARDED,
      method: formulaMethod({
        erro: "primary_result",
        U: "expanded_uncertainty",
        veff: "effective_degrees_of_freedom",
        emt_inf: "tolerance_lower_limit",
      }),
      results: { erro: "0.1", U: "0.2", veff: "Infinity", emt_inf: "-0.5" },
    });
    const [table] = record.tables;
    expect(table?.tableKey).toBe("");
    expect(table?.points[0]).toMatchObject({
      lowerLimit: "-0.5",
      upperLimit: null,
      expandedUncertainty: "0.2",
      combinedStandardUncertainty: null,
      distribution: null,
      conformanceProbability: null,
      decisionRisk: null,
    });
  });

  it("states no probability or risk without a distribution or a positive guard band", () => {
    const roles = {
      erro: "primary_result",
      u_c: "combined_standard_uncertainty",
      U: "expanded_uncertainty",
      emt: "tolerance_upper_limit",
    };
    const method = formulaMethod(roles);
    const results = { erro: "0.1", u_c: "0.1", U: "0.2", emt: "0.5" };
    expect(
      evaluateConformity({ engine, rule: GUARDED, method, results }).tables[0]
        ?.points[0],
    ).toMatchObject({
      distribution: null,
      conformanceProbability: null,
      decisionRisk: null,
    });
    const point = evaluateConformity({
      engine,
      rule: {
        ...GUARDED,
        guardBand: { basis: "customer_agreed", multiplier: "0" },
      },
      method: formulaMethod({
        ...roles,
        veff: "effective_degrees_of_freedom",
      }),
      results: { ...results, veff: "Infinity" },
    }).tables[0]?.points[0];
    expect(point?.conformanceProbability).not.toBeNull();
    expect(point?.decisionRisk).toBeNull();
  });

  it("claims a bound of ILAC-G8 only when every point keeps it, the bound itself included", () => {
    const method = formulaMethod(
      {
        erro: "primary_result",
        u_c: "combined_standard_uncertainty",
        U: "expanded_uncertainty",
        veff: "effective_degrees_of_freedom",
        emt: "tolerance_upper_limit",
      },
      "pontos",
    );
    expect(
      evaluateConformity({
        engine,
        rule: GUARDED,
        method,
        results: two(["Infinity", "Infinity"]),
      }).claimHolds,
    ).toBe(true);
    expect(
      evaluateConformity({
        engine,
        rule: GUARDED,
        method,
        results: two(["Infinity", "2"]),
      }).claimHolds,
    ).toBe(false);
    expect(
      evaluateConformity({
        engine,
        rule: {
          kind: "simple_acceptance",
          specification: "EMT",
          conformanceProbabilityOnCertificate: false,
        },
        method,
        results: two(["Infinity", "Infinity"]),
      }).claimHolds,
    ).toBe(true);
    expect(
      evaluateConformity({
        engine,
        rule: GUARDED,
        method,
        results: { erro: [null], emt: ["1"] },
      }).claimHolds,
    ).toBe(false);
  });

  it("knows whether a method declares tolerance limits", () => {
    expect(
      declaresToleranceLimits(
        formulaMethod({ e: "primary_result", l: "tolerance_lower_limit" }),
      ),
    ).toBe(true);
    expect(
      declaresToleranceLimits(
        formulaMethod({ e: "primary_result", l: "tolerance_upper_limit" }),
      ),
    ).toBe(true);
    expect(
      declaresToleranceLimits(formulaMethod({ e: "primary_result" })),
    ).toBe(false);
    expect(
      declaresToleranceLimits({
        formulas: [
          ...formulaMethod({ a: "primary_result" }, "sem_limite").formulas,
          ...formulaMethod(
            { b: "primary_result", l: "tolerance_upper_limit" },
            "com_limite",
          ).formulas,
        ],
      }),
    ).toBe(true);
  });
});
