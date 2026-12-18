import { describe, expect, it } from "vitest";

import {
  compileMethodDraft,
  type MethodDraft,
  type MethodFormula,
} from "../src";
import { engine, validDraft } from "./support";

function rowScope() {
  return { kind: "table_row", tableKey: "pontos" } as const;
}

const inputs: MethodDraft["inputs"] = [
  {
    kind: "table",
    key: "pontos",
    label: "Pontos",
    columns: [
      { key: "ref", label: "Referência", type: "number" },
      { key: "l1", label: "Leitura 1", type: "number" },
      { key: "l2", label: "Leitura 2", type: "number" },
      { key: "l3", label: "Leitura 3", type: "number" },
      { key: "u_ref", label: "u do padrão", type: "number" },
    ],
  },
];

function row(
  key: string,
  expression: string,
  role?: NonNullable<MethodFormula["reporting"]>["role"],
  phase?: "before" | "after",
): MethodFormula {
  return {
    key,
    label: key,
    expression,
    scope: rowScope(),
    ...(role ? { reporting: { role, ...(phase ? { phase } : {}) } } : {}),
  };
}

const BASE: MethodFormula[] = [
  row("m", "(l1 + l2 + l3) / 3", "mean_indication"),
  row("erro", "m - ref", "primary_result"),
  row("var_rep", "((l1 - m) ^ 2 + (l2 - m) ^ 2 + (l3 - m) ^ 2) / 6"),
  row("var_c", "var_rep + u_ref ^ 2"),
  row("u_c", "sqrt(var_c)", "combined_standard_uncertainty"),
  row(
    "veff",
    "(var_c ^ 2) / ((var_rep ^ 2) / 2)",
    "effective_degrees_of_freedom",
  ),
  row(
    "k",
    "student_t_inverse_2t(1 - coverage_probability, veff)",
    "coverage_factor",
  ),
  row("U", "k * u_c", "expanded_uncertainty"),
];

function draft(formulas: MethodFormula[] = BASE): MethodDraft {
  return validDraft({
    inputs,
    formulas,
    coverage: { kind: "probability", probability: "0.9545" },
    acceptanceCriteria: [],
    previewScenarios: [],
  });
}

function codes(formulas: MethodFormula[]): string[] {
  return compileMethodDraft(draft(formulas), { engine }).diagnostics.map(
    (item) => item.code,
  );
}

function replaced(key: string, next: MethodFormula): MethodFormula[] {
  return BASE.map((formula) => (formula.key === key ? next : formula));
}

describe("the method declares which output is which, and the compiler checks it", () => {
  it("accepts a result row that declares its value, U, u_c, k and the ν_eff its k is computed with", () => {
    expect(codes(BASE)).toEqual([]);
  });

  it("refuses two outputs declaring one role for the same row", () => {
    expect(
      codes([...BASE, row("U2", "2 * u_c", "expanded_uncertainty")]),
    ).toContain("REPORTING_ROLE_DUPLICATED");
  });

  it("lets the same role appear once per phase", () => {
    const phased = (phase: "before" | "after") =>
      BASE.map((formula) => ({
        ...formula,
        key: `${formula.key}_${phase}`,
        expression: formula.expression.replace(
          /\b(m|erro|var_rep|var_c|u_c|veff|k|U)\b/g,
          `$1_${phase}`,
        ),
        ...(formula.reporting
          ? { reporting: { ...formula.reporting, phase } }
          : {}),
      }));
    expect(
      codes([...phased("before"), ...phased("after")]).filter((code) =>
        code.startsWith("REPORTING_"),
      ),
    ).toEqual([]);
  });

  it("refuses a stated probability whose row declares no ν_eff (the tachometer that printed 0)", () => {
    expect(
      codes(
        replaced(
          "veff",
          row("veff", "(var_c ^ 2) / ((var_rep ^ 2) / 2)", "auxiliary"),
        ),
      ),
    ).toContain("REPORTING_DEGREES_OF_FREEDOM_MISSING");
  });

  it("refuses a stated probability whose row declares no coverage factor", () => {
    expect(
      codes(
        replaced(
          "k",
          row("k", "student_t_inverse_2t(1 - coverage_probability, veff)"),
        ),
      ),
    ).toEqual(
      expect.arrayContaining([
        "REPORTING_COVERAGE_FACTOR_MISSING",
        "REPORTING_T_QUANTILE_OUTSIDE_COVERAGE_FACTOR",
      ]),
    );
  });

  it("refuses a t quantile computed with something other than the declared ν_eff", () => {
    const formulas = [
      ...replaced(
        "k",
        row(
          "k",
          "if_zero(var_rep, 2, student_t_inverse_2t(1 - coverage_probability, var_rep))",
          "coverage_factor",
        ),
      ),
    ];
    expect(codes(formulas)).toContain(
      "REPORTING_T_QUANTILE_NOT_DECLARED_DEGREES_OF_FREEDOM",
    );
  });

  it("accepts the tachometer's if_zero form when the t quantile reads the declared ν_eff", () => {
    const formulas = replaced(
      "k",
      row(
        "k",
        "if_zero(var_rep, 2, student_t_inverse_2t(1 - coverage_probability, veff))",
        "coverage_factor",
      ),
    );
    expect(
      codes(formulas).filter((code) => code.startsWith("REPORTING_")),
    ).toEqual([]);
  });

  it("refuses an expanded uncertainty whose row declares no value", () => {
    expect(
      codes(
        BASE.filter(
          (formula) => formula.key !== "erro" && formula.key !== "m",
        ).concat([row("m", "(l1 + l2 + l3) / 3"), row("erro", "m - ref")]),
      ),
    ).toContain("REPORTING_RESULT_VALUE_MISSING");
  });

  it("refuses k, ν_eff or u_c declared in a row with no expanded uncertainty", () => {
    expect(codes(BASE.filter((formula) => formula.key !== "U"))).toContain(
      "REPORTING_EXPANDED_UNCERTAINTY_MISSING",
    );
  });

  it("refuses a model and a formula both claiming the row's U", () => {
    const withModel = draft(BASE);
    const result = compileMethodDraft(
      {
        ...withModel,
        measurementModels: [
          {
            key: "modelo",
            label: "Modelo",
            scope: rowScope(),
            measurand: "E",
            expression: "x",
            coverageProbability: "0.9545",
            reporting: { role: "primary_result" },
            quantities: [
              {
                symbol: "x",
                source: {
                  kind: "table_column",
                  tableKey: "pontos",
                  columnKey: "ref",
                },
                uncertainty: { kind: "standard", standardUncertainty: "0.1" },
              },
            ],
          },
        ],
      },
      { engine },
    );
    expect(result.diagnostics.map((item) => item.code)).toContain(
      "REPORTING_ROLE_DUPLICATED",
    );
  });
});
