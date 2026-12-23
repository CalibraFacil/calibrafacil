import { describe, expect, it } from "vitest";
import type { ModelResult } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  executeCompiledMethod,
  monteCarloSlots,
  type CompiledMethod,
  type MethodDraft,
  type MethodMeasurementModel,
  type MethodQuantity,
} from "../src";
import { engine, recordingEngine } from "./support";

type Model = MethodMeasurementModel;

type Extra = {
  scope?: Model["scope"];
  relationships?: Model["relationships"];
  coverageProbability?: string;
  expression?: string;
};

function draft(
  models: Model[],
  inputs: MethodDraft["inputs"] = [],
): MethodDraft {
  return {
    id: "linked",
    version: 1,
    status: "draft",
    name: "Linked models",
    inputs,
    formulas: [],
    measurementModels: models,
    acceptanceCriteria: [],
    previewScenarios: [],
    metadata: {},
  };
}

function compiled(value: MethodDraft): CompiledMethod {
  const result = compileMethodDraft(JSON.parse(JSON.stringify(value)), {
    engine,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.method;
}

function codes(value: MethodDraft): string[] {
  return compileMethodDraft(JSON.parse(JSON.stringify(value)), {
    engine,
  }).diagnostics.map((item) => item.code);
}

function standard(
  symbol: string,
  estimate: string,
  u: string,
  shared?: boolean,
): MethodQuantity {
  return {
    symbol,
    source: { kind: "constant", value: estimate },
    uncertainty: { kind: "standard", standardUncertainty: u },
    ...(shared === undefined ? {} : { shared }),
  };
}

function link(symbol: string, key: string): MethodQuantity {
  return { symbol, uncertainty: { kind: "measurementModel", key } };
}

function model(
  key: string,
  expression: string,
  quantities: MethodQuantity[],
  extra: Extra = {},
): Model {
  return {
    key,
    label: key,
    measurand: key,
    expression: extra.expression ?? expression,
    quantities,
    coverageProbability: extra.coverageProbability ?? "0.95",
    degreesOfFreedomRule: "fractional",
    dominantContributionCoverage: "student_t",
    ...(extra.scope ? { scope: extra.scope } : {}),
    ...(extra.relationships ? { relationships: extra.relationships } : {}),
  };
}

function scalar(
  execution: ReturnType<typeof executeCompiledMethod>,
  key: string,
): ModelResult {
  const result = execution.measurementModelResults.find(
    (entry) => entry.key === key,
  )?.result;
  if (result === undefined || Array.isArray(result)) {
    throw new Error(`no scalar result for ${key}`);
  }
  return result;
}

function independentSum(
  terms: { estimate: string; u: string; sign: "+" | "-" }[],
): ModelResult {
  const [outcome] = engine.batch([
    {
      op: "model.evaluate",
      input: {
        formula: terms
          .map((term, index) => `${term.sign}y${index}`)
          .join("")
          .replace(/^\+/, ""),
        quantities: Object.fromEntries(
          terms.map((term, index) => [
            `y${index}`,
            {
              estimate: term.estimate,
              uncertainty: { kind: "standard", standardUncertainty: term.u },
            },
          ]),
        ),
        coverageProbability: "0.95",
        degreesOfFreedomRule: "fractional",
      },
    },
  ]);
  if (!outcome?.ok) throw new Error("independent sum failed");
  return outcome.result;
}

describe("JCGM 102:2011 9.2: the additive bivariate model, Y1 = X1 + X3 and Y2 = X2 + X3", () => {
  const unit = (symbol: string) => standard(symbol, "0", "1", true);
  const method = compiled(
    draft([
      model("y1", "x1 + x3", [unit("x1"), unit("x3")]),
      model("y2", "x2 + x3", [unit("x2"), unit("x3")]),
      model("d", "a - b", [link("a", "y1"), link("b", "y2")]),
    ]),
  );
  const recording = recordingEngine();
  const execution = executeCompiledMethod(
    method,
    { inputs: {} },
    { engine: recording.engine },
  );

  it("sends the three models in one joint request over one table of quantities", () => {
    const stated = {
      coverageProbability: "0.95",
      degreesOfFreedomRule: "fractional",
    };
    expect(execution.diagnostics).toEqual([]);
    const joint = recording.calls
      .flat()
      .filter((request) => request.op === "model.evaluateJoint");
    expect(joint).toHaveLength(1);
    expect(joint[0]?.op === "model.evaluateJoint" && joint[0].input).toEqual({
      quantities: {
        x1: {
          estimate: "0",
          uncertainty: { kind: "standard", standardUncertainty: "1" },
          metadata: undefined,
        },
        x2: {
          estimate: "0",
          uncertainty: { kind: "standard", standardUncertainty: "1" },
          metadata: undefined,
        },
        x3: {
          estimate: "0",
          uncertainty: { kind: "standard", standardUncertainty: "1" },
          metadata: undefined,
        },
      },
      measurands: [
        { name: "y1", formula: "x1+x3", ...stated },
        { name: "y2", formula: "x2+x3", ...stated },
        { name: "d", formula: "y1-y2", ...stated },
      ],
      coverageProbability: "0.95",
      degreesOfFreedomRule: "fractional",
    });
  });

  it("gives the published covariance matrix: u(y1) = u(y2) = √2 and r(y1, y2) = 0.5 (Table 3, GUF)", () => {
    const [record] = execution.jointResults ?? [];
    expect(record?.models).toEqual(["y1", "y2", "d"]);
    expect(record?.covariance).toEqual([
      ["2", "1", "1"],
      ["1", "2", "-1"],
      ["1", "-1", "2"],
    ]);
    expect(record?.correlation[0]?.[1]).toBe("0.5");
  });

  it("the difference of the two results has the common effect cancelled, where adding them as independent would not", () => {
    const d = scalar(execution, "d");
    expect(d.combinedVariance).toBe("2");
    expect(d.budget.map((entry) => [entry.symbol, entry.sensitivity])).toEqual([
      ["x1", "1"],
      ["x2", "-1"],
      ["x3", "0"],
    ]);
    const y1 = scalar(execution, "y1");
    const y2 = scalar(execution, "y2");
    const independent = independentSum([
      { estimate: y1.value, u: y1.combinedStandardUncertainty, sign: "+" },
      { estimate: y2.value, u: y2.combinedStandardUncertainty, sign: "-" },
    ]);
    expect({
      joint: d.combinedStandardUncertainty,
      asIfIndependent: independent.combinedStandardUncertainty,
    }).toEqual({
      joint: "1.414213562373095048801688724209698",
      asIfIndependent: "2",
    });
  });

  it("a linked model with no declared correlation keeps its second-order assessment and its dominant-contribution check", () => {
    const d = scalar(execution, "d");
    expect(d.secondOrder).toBeDefined();
    expect(d.diagnostics.map((item) => item.code)).not.toContain(
      "DIAG_SECOND_ORDER_CORRELATED_INPUTS",
    );
  });

  it("the Monte Carlo validation of a linked model runs its composed model alone, a legitimate single-output model", () => {
    const { slots } = monteCarloSlots(
      method,
      [{ key: "s", label: "s", inputs: {} }],
      engine,
    );
    const run = slots.find((entry) => entry.modelKey === "d");
    expect(run?.request.input.formula).toBe("(x1+x3)-(x2+x3)");
    expect(Object.keys(run?.request.input.quantities ?? {}).sort()).toEqual([
      "x1",
      "x2",
      "x3",
    ]);
  });
});

describe("JCGM 102:2011 9.4 (GUM H.2): resistance, reactance and impedance from one V, I and φ", () => {
  const series = (symbol: string, values: string[]): MethodQuantity => ({
    symbol,
    uncertainty: {
      kind: "typeA",
      observations: {
        kind: "values",
        sources: values.map((value) => ({ kind: "constant", value })),
      },
    },
    shared: true,
  });
  const inputs = [
    series("V", ["5.007", "4.994", "5.005", "4.990", "4.999", "4.999"]),
    series("I", ["19.663", "19.639", "19.640", "19.685", "19.678", "19.661"]),
    series("phi", [
      "1.0456",
      "1.0438",
      "1.0468",
      "1.0428",
      "1.0433",
      "1.04446",
    ]),
  ];
  const relationships: Model["relationships"] = [
    { kind: "covariance", between: ["V", "I"], value: "-0.000216 / 30" },
    { kind: "covariance", between: ["V", "phi"], value: "0.0000414 / 30" },
    { kind: "covariance", between: ["I", "phi"], value: "-0.0000919 / 30" },
  ];
  const method = compiled(
    draft([
      model("R", "1000 * V / I * cos(phi)", inputs, { relationships }),
      model("X", "1000 * V / I * sin(phi)", inputs, { relationships }),
      model("Z", "sqrt(r ^ 2 + x ^ 2)", [link("r", "R"), link("x", "X")]),
    ]),
  );
  const execution = executeCompiledMethod(method, { inputs: {} }, { engine });

  it("reproduces Table 11, row GUF, to its printed digits, from the six sets of Table 8", () => {
    expect(execution.diagnostics).toEqual([]);
    const figures = (key: string) => {
      const result = scalar(execution, key);
      return [
        Number(result.value).toFixed(3),
        Number(result.combinedStandardUncertainty).toFixed(3),
      ];
    };
    expect(figures("R")).toEqual(["127.732", "0.058"]);
    expect(figures("X")).toEqual(["219.847", "0.241"]);
    expect(figures("Z")).toEqual(["254.260", "0.193"]);
    const [record] = execution.jointResults ?? [];
    const r = (row: number, column: number) =>
      Number(record?.correlation[row]?.[column]);
    expect(r(0, 1).toFixed(3)).toBe("-0.588");
    expect(r(0, 2).toFixed(3)).toBe("-0.485");
    expect(((1 - r(1, 2)) * 100).toFixed(3)).toBe("0.749");
  });

  it("each linked result whose composed model holds the correlated inputs has its second-order assessment, made with those inputs taken as jointly normal, and names the three Type A inputs whose own distribution is a Student t", () => {
    for (const key of ["R", "X", "Z"]) {
      const result = scalar(execution, key);
      expect(result.secondOrder).toBeDefined();
      expect(result.diagnostics).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: "DIAG_COVARIANCE_TERMS_INCLUDED" }),
          expect.objectContaining({
            code: "DIAG_SECOND_ORDER_CORRELATED_INPUTS",
            params: { count: "3", quantities: ["I", "V", "phi"] },
          }),
        ]),
      );
      expect(result.diagnostics.map((item) => item.code)).not.toContain(
        "DIAG_SECOND_ORDER_SIGNIFICANT",
      );
    }
  });
});

describe("GUM-6 10.5.2: ten 1 kΩ resistors calibrated against one standard, then put in series", () => {
  const alphas = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `1.00000${i - 1}`);
  const resistors = alphas.map((alpha, index) =>
    model(`R${index + 1}`, `a * RS`, [
      standard("a", alpha, "0.0000001", false),
      standard("RS", "1000", "0.1", true),
    ]),
  );
  const series = model(
    "Rref",
    alphas.map((_, index) => `r${index + 1}`).join(" + "),
    alphas.map((_, index) => link(`r${index + 1}`, `R${index + 1}`)),
  );
  const execution = executeCompiledMethod(
    compiled(draft([...resistors, series])),
    { inputs: {} },
    { engine },
  );

  it("states u(Rref) ≈ 1 Ω, the standard's uncertainty counted ten times, where the ten results as independent give 0.32 Ω", () => {
    expect(execution.diagnostics).toEqual([]);
    const joint = scalar(execution, "Rref");
    const independent = independentSum(
      alphas.map((_, index) => {
        const result = scalar(execution, `R${index + 1}`);
        return {
          estimate: result.value,
          u: result.combinedStandardUncertainty,
          sign: "+" as const,
        };
      }),
    );
    expect({
      joint: Number(joint.combinedStandardUncertainty).toFixed(6),
      asIfIndependent: Number(independent.combinedStandardUncertainty).toFixed(
        6,
      ),
    }).toEqual({ joint: "1.000005", asIfIndependent: "0.316229" });
  });
});

describe("a constructed method: the change an adjustment produces, per point, against the same weights", () => {
  const points: MethodDraft["inputs"] = [
    {
      kind: "table",
      key: "pontos",
      label: "Pontos",
      columns: [
        { key: "antes", label: "Indicação antes", type: "number" },
        { key: "apos", label: "Indicação após", type: "number" },
        { key: "massa", label: "Massa dos pesos", type: "number" },
        { key: "u_massa", label: "u dos pesos", type: "number" },
      ],
    },
  ];
  const row = { kind: "table_row", tableKey: "pontos" } as const;
  const column = (columnKey: string) =>
    ({ kind: "table_column", tableKey: "pontos", columnKey }) as const;
  const error = (key: string, reading: string): Model =>
    model(
      key,
      "I - m + d",
      [
        {
          symbol: "I",
          source: column(reading),
          uncertainty: { kind: "standard", standardUncertainty: 0 },
          shared: false,
        },
        {
          symbol: "m",
          source: column("massa"),
          uncertainty: { kind: "standard", standardUncertainty: "u_massa" },
          shared: true,
        },
        {
          symbol: "d",
          source: { kind: "constant", value: 0 },
          uncertainty: { kind: "rectangular", halfWidth: "0.05" },
          shared: false,
        },
      ],
      { scope: row },
    );
  const method = compiled(
    draft(
      [
        error("antes", "antes"),
        error("apos", "apos"),
        model(
          "mudanca",
          "depois - antes",
          [link("depois", "apos"), link("antes", "antes")],
          {
            scope: row,
          },
        ),
      ],
      points,
    ),
  );
  const inputs = {
    pontos: [
      { antes: "100.3", apos: "100.0", massa: "100.0002", u_massa: "0.08" },
      { antes: "200.5", apos: "200.1", massa: "200.0004", u_massa: "0.16" },
    ],
  };
  const execution = executeCompiledMethod(method, { inputs }, { engine });
  const rows = (key: string): ModelResult[] => {
    const result = execution.measurementModelResults.find(
      (entry) => entry.key === key,
    )?.result;
    return Array.isArray(result) ? result : [];
  };

  it("evaluates each point in one joint request and records the covariance with the execution", () => {
    expect(execution.diagnostics).toEqual([]);
    expect(execution.jointResults?.map((entry) => entry.row)).toEqual([0, 1]);
    expect(
      execution.calls.filter((call) => call.op === "model.evaluateJoint"),
    ).toHaveLength(2);
    const [first] = execution.jointResults ?? [];
    expect(first?.covariance[0]?.[1]).toBe("0.0064");
  });

  it("the weights cancel in the change, where the two results taken as independent count them twice", () => {
    const changes = rows("mudanca");
    const independent = rows("antes").map((before, index) => {
      const after = rows("apos")[index];
      if (!after) throw new Error("no row");
      return independentSum([
        {
          estimate: after.value,
          u: after.combinedStandardUncertainty,
          sign: "+",
        },
        {
          estimate: before.value,
          u: before.combinedStandardUncertainty,
          sign: "-",
        },
      ]).combinedStandardUncertainty;
    });
    expect({
      values: changes.map((change) => change.value),
      joint: changes.map((change) => change.combinedStandardUncertainty),
      asIfIndependent: independent,
    }).toEqual({
      values: ["-0.3", "-0.4"],
      joint: [
        "0.04082482904638630163662140124509819",
        "0.04082482904638630163662140124509819",
      ],
      asIfIndependent: [
        "0.1202774570177914372863325977450336",
        "0.2299275248130737971274323536216692",
      ],
    });
    expect(
      changes[0]?.budget.map((entry) => [entry.symbol, entry.sensitivity]),
    ).toEqual([
      ["antes__I", "-1"],
      ["antes__d", "-1"],
      ["apos__I", "1"],
      ["apos__d", "1"],
      ["m", "0"],
    ]);
  });
});

describe("the compiler's refusals of a link", () => {
  const base = (quantities: MethodQuantity[], extra: Extra = {}) =>
    model("b", "a2 + y", quantities, extra);

  it("a model reads only a model declared before it, and one that exists", () => {
    expect(
      codes(
        draft([
          model("a", "x + y", [link("y", "b"), standard("x", "1", "0.1")]),
          model("b", "z", [standard("z", "1", "0.1")]),
        ]),
      ),
    ).toContain("MEASUREMENT_MODEL_LINK_INVALID");
    expect(codes(draft([model("a", "y", [link("y", "nenhum")])]))).toContain(
      "MEASUREMENT_MODEL_LINK_INVALID",
    );
  });

  it("the same symbol in two linked models must be declared shared or not, and shared ones must agree", () => {
    const first = model("a", "x", [standard("x", "1", "0.1")]);
    expect(
      codes(
        draft([
          first,
          base(
            [
              link("a2", "a"),
              standard("y", "1", "0.1"),
              standard("x", "1", "0.1"),
            ],
            { expression: "a2 + y + x" },
          ),
        ]),
      ),
    ).toContain("MEASUREMENT_MODEL_LINKED_QUANTITY_UNDECLARED");
    const sharedFirst = model("a", "x", [standard("x", "1", "0.1", true)]);
    expect(
      codes(
        draft([
          sharedFirst,
          base(
            [
              link("a2", "a"),
              standard("y", "1", "0.1"),
              standard("x", "1", "0.2", true),
            ],
            {
              expression: "a2 + y + x",
            },
          ),
        ]),
      ),
    ).toContain("MEASUREMENT_MODEL_LINKED_QUANTITY_DIFFERS");
  });

  it("linked models each keep their own coverage: the probability, the rule and the factor, with the fingerprints of the model alone", () => {
    const first = model("a", "x", [standard("x", "1", "0.1")], {
      coverageProbability: "0.9545",
    });
    const compiled = compileMethodDraft(
      draft([first, base([link("a2", "a"), standard("y", "1", "0.2")])]),
      { engine },
    );
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
    const execution = executeCompiledMethod(
      compiled.method,
      { inputs: {} },
      { engine },
    );
    const results = execution.measurementModelResults.map((entry) =>
      Array.isArray(entry.result) ? null : entry.result,
    );
    expect(results.map((result) => result?.coverageProbability)).toEqual([
      "0.9545",
      "0.95",
    ]);
    expect(results.map((result) => result?.coverageFactor.slice(0, 7))).toEqual(
      ["2.00000", "1.95996"],
    );
    const alone = engine.evaluateModel({
      formula: "x",
      quantities: {
        x: {
          estimate: "1",
          uncertainty: { kind: "standard", standardUncertainty: "0.1" },
        },
      },
      coverageProbability: "0.9545",
      degreesOfFreedomRule: "fractional",
    });
    expect(results[0]?.inputFingerprint).toBe(alone.inputFingerprint);
    expect(results[0]?.resultFingerprint).toBe(alone.resultFingerprint);
    expect(execution.jointResults?.[0]?.inputFingerprint).not.toBe(
      alone.inputFingerprint,
    );
  });

  it("linked models declare no explicit sensitivity", () => {
    const withSensitivity = model("a", "x", [
      standard("x", "1", "0.1"),
      { ...standard("s", "0", "0.1"), sensitivity: 1 },
    ]);
    expect(
      codes(
        draft([
          withSensitivity,
          base([link("a2", "a"), standard("y", "1", "0.1")]),
        ]),
      ),
    ).toContain("MEASUREMENT_MODEL_LINKED_SENSITIVITY");
  });

  it("a model evaluated once cannot read one evaluated per row", () => {
    const table: MethodDraft["inputs"] = [
      {
        kind: "table",
        key: "pontos",
        label: "Pontos",
        columns: [{ key: "v", label: "v", type: "number" }],
      },
    ];
    expect(
      codes(
        draft(
          [
            model(
              "a",
              "x",
              [
                {
                  symbol: "x",
                  source: {
                    kind: "table_column",
                    tableKey: "pontos",
                    columnKey: "v",
                  },
                  uncertainty: { kind: "standard", standardUncertainty: "0.1" },
                },
              ],
              { scope: { kind: "table_row", tableKey: "pontos" } },
            ),
            base([link("a2", "a"), standard("y", "1", "0.1")]),
          ],
          table,
        ),
      ),
    ).toContain("MEASUREMENT_MODEL_LINK_INVALID");
  });
});
