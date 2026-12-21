import { describe, expect, it } from "vitest";

import {
  buildOfficialExecutionResults,
  compileMethodDraft,
  executeCompiledMethod,
  type MethodDraft,
  type MethodFormula,
} from "../src";
import { engine, validDraft } from "./support";

const readings: MethodDraft["inputs"] = [
  { kind: "scalar", key: "l1", label: "Leitura 1", required: true },
  { kind: "scalar", key: "l2", label: "Leitura 2", required: true },
  { kind: "scalar", key: "l3", label: "Leitura 3", required: true },
  { kind: "scalar", key: "u_ref", label: "u do padrão", required: true },
  { kind: "scalar", key: "d", label: "Resolução", required: true },
];

const common: MethodFormula[] = [
  {
    required: true,
    key: "m",
    label: "Média",
    expression: "(l1 + l2 + l3) / 3",
    reporting: { role: "mean_indication" },
  },
  {
    required: true,
    key: "u_rep",
    label: "u repetibilidade",
    expression:
      "sqrt(((l1 - m) ^ 2 + (l2 - m) ^ 2 + (l3 - m) ^ 2) / 2) / sqrt(3)",
  },
  {
    required: true,
    key: "u_res",
    label: "u resolução",
    expression: "(d / 2) / sqrt(3)",
  },
];

function budget(
  veff: string,
  coverage: MethodDraft["coverage"],
  k = "student_t_inverse_2t(1 - coverage_probability, veff)",
  extra: MethodFormula[] = [],
): MethodDraft {
  return validDraft({
    inputs: readings,
    formulas: [
      ...common,
      ...extra,
      {
        required: true,
        key: "u_c",
        label: "u combinada",
        expression: "sqrt(u_rep ^ 2 + u_res ^ 2 + u_ref ^ 2)",
      },
      {
        required: true,
        key: "veff",
        label: "ν efetivo",
        expression: veff,
        reporting: { role: "effective_degrees_of_freedom" },
      },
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
        expression: "k * u_c",
        reporting: { role: "expanded_uncertainty" },
      },
    ],
    ...(coverage ? { coverage } : {}),
    acceptanceCriteria: [],
    previewScenarios: [],
  });
}

const ROUNDED_VEFF = "(u_c ^ 4) / ((u_rep ^ 4) / 2)";

const VARIANCES: MethodFormula[] = [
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
];

const RATIONAL_VEFF = "(var_c ^ 2) / ((var_rep ^ 2) / 2)";

const PROBABILITY: NonNullable<MethodDraft["coverage"]> = {
  kind: "probability",
  probability: "0.9545",
  degreesOfFreedomRule: "truncated",
};

const INPUTS = {
  l1: "1502",
  l2: "1501",
  l3: "1503",
  u_ref: "0.5",
  d: "1",
};

function codes(draft: MethodDraft): string[] {
  return compileMethodDraft(draft, { engine }).diagnostics.map(
    (item) => item.code,
  );
}

describe("a method states its coverage once, as data", () => {
  it("refuses an expanded uncertainty with no coverage declared", () => {
    expect(codes(budget(RATIONAL_VEFF, undefined, "2", VARIANCES))).toContain(
      "METHOD_COVERAGE_UNDECLARED",
    );
  });

  it("refuses a t quantile that writes the probability as a literal", () => {
    expect(
      codes(
        budget(
          RATIONAL_VEFF,
          PROBABILITY,
          "student_t_inverse_2t(0.0455, veff)",
          VARIANCES,
        ),
      ),
    ).toContain("METHOD_COVERAGE_NOT_READ");
  });

  it("refuses a t quantile in a method that fixes its coverage factor", () => {
    expect(
      codes(
        budget(
          RATIONAL_VEFF,
          { kind: "factor", factor: "2", probability: "0.9545" },
          "student_t_inverse_2t(1 - coverage_probability, veff)",
          VARIANCES,
        ),
      ),
    ).toContain("METHOD_COVERAGE_NOT_READ");
  });

  it("refuses a probability without the rule for the degrees of freedom of k", () => {
    expect(
      codes(
        budget(
          RATIONAL_VEFF,
          { kind: "probability", probability: "0.9545" },
          undefined,
          VARIANCES,
        ),
      ),
    ).toContain("METHOD_COVERAGE_DEGREES_OF_FREEDOM_RULE_MISSING");
  });

  it("refuses the fractional rule where a formula takes k from student_t_inverse_2t, which truncates", () => {
    expect(
      codes(
        budget(
          RATIONAL_VEFF,
          {
            kind: "probability",
            probability: "0.9545",
            degreesOfFreedomRule: "fractional",
          },
          undefined,
          VARIANCES,
        ),
      ),
    ).toContain("METHOD_COVERAGE_FRACTIONAL_RULE_IN_FORMULA");
  });

  it("refuses a key that takes a reserved name", () => {
    const draft = budget(RATIONAL_VEFF, PROBABILITY, undefined, VARIANCES);
    expect(
      codes({
        ...draft,
        inputs: [
          ...draft.inputs,
          {
            kind: "scalar",
            key: "coverage_probability",
            label: "p",
            required: false,
          },
        ],
      }),
    ).toContain("METHOD_COVERAGE_NAME_TAKEN");
  });

  it("records the declared probability in the compiled method, the execution and the stored envelope", () => {
    const compiled = compileMethodDraft(
      budget(RATIONAL_VEFF, PROBABILITY, undefined, VARIANCES),
      { engine },
    );
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
    expect(compiled.method.coverage).toEqual(PROBABILITY);
    const execution = executeCompiledMethod(
      compiled.method,
      { inputs: INPUTS },
      { engine },
    );
    expect(execution.ok).toBe(true);
    expect(execution.coverage).toEqual(PROBABILITY);
    const envelope =
      buildOfficialExecutionResults(execution).__compiledExecution;
    expect(envelope).toMatchObject({ coverage: PROBABILITY });
  });

  it("canonicalizes the declared text, so its fingerprint does not depend on the spelling", () => {
    const written = compileMethodDraft(
      budget(
        RATIONAL_VEFF,
        {
          kind: "probability",
          probability: "0.95450",
          degreesOfFreedomRule: "truncated",
        },
        undefined,
        VARIANCES,
      ),
      { engine },
    );
    const canonical = compileMethodDraft(
      budget(RATIONAL_VEFF, PROBABILITY, undefined, VARIANCES),
      { engine },
    );
    if (!written.ok || !canonical.ok) throw new Error("compile failed");
    expect(written.method.coverage).toEqual(PROBABILITY);
    expect(written.method.methodFingerprint).toBe(
      canonical.method.methodFingerprint,
    );
  });

  const fixedFactorDraft = (
    factor: string,
    probability: string,
    degrees: boolean,
  ) =>
    validDraft({
      inputs: readings,
      formulas: [
        ...common,
        {
          required: true,
          key: "u_c",
          label: "u combinada",
          expression: "sqrt(u_rep ^ 2 + u_res ^ 2 + u_ref ^ 2)",
        },
        ...(degrees
          ? [
              {
                required: true,
                key: "nu",
                label: "graus de liberdade efetivos",
                expression: "1000000000",
                reporting: { role: "effective_degrees_of_freedom" as const },
              },
            ]
          : []),
        {
          required: true,
          key: "U",
          label: "U",
          expression: "coverage_factor * u_c",
          reporting: { role: "expanded_uncertainty" },
        },
      ],
      coverage: { kind: "factor", factor, probability },
      acceptanceCriteria: [],
      previewScenarios: [],
    });

  it("lets a fixed coverage factor be read by name", () => {
    const compiled = compileMethodDraft(fixedFactorDraft("2", "0.9545", true), {
      engine,
    });
    expect(compiled.ok).toBe(true);
  });

  it("refuses a fixed coverage factor whose rows compute no effective degrees of freedom", () => {
    const compiled = compileMethodDraft(
      fixedFactorDraft("2", "0.9545", false),
      { engine },
    );
    expect(compiled.ok).toBe(false);
    expect(compiled.diagnostics.map((item) => item.code)).toContain(
      "REPORTING_FIXED_FACTOR_DEGREES_OF_FREEDOM_MISSING",
    );
  });

  it("refuses a fixed coverage factor below the normal factor of its stated probability", () => {
    const below = compileMethodDraft(fixedFactorDraft("2", "0.99", true), {
      engine,
    });
    expect(below.ok).toBe(false);
    expect(
      below.diagnostics.find(
        (item) => item.code === "METHOD_COVERAGE_FACTOR_BELOW_NORMAL",
      )?.details,
    ).toEqual({ factor: "2.00", normalFactor: "2.58", probability: "0.99" });
    const equal = compileMethodDraft(fixedFactorDraft("1.96", "0.95", true), {
      engine,
    });
    expect(equal.ok).toBe(true);
  });
});

describe("degrees of freedom that a rounded function feeds", () => {
  it("warns when the t quantile's ν passes through a square root and a fourth power", () => {
    const result = compileMethodDraft(budget(ROUNDED_VEFF, PROBABILITY), {
      engine,
    });
    expect(
      result.diagnostics.filter(
        (item) => item.code === "FORMULA_TRUNCATED_ARGUMENT_ROUNDED",
      ),
    ).toEqual([
      expect.objectContaining({
        severity: "warning",
        path: "formulas.k",
        details: { function: "student_t_inverse_2t" },
      }),
    ]);
  });

  it("says nothing when ν is written from the variances", () => {
    expect(
      codes(budget(RATIONAL_VEFF, PROBABILITY, undefined, VARIANCES)),
    ).not.toContain("FORMULA_TRUNCATED_ARGUMENT_ROUNDED");
  });

  it("enters the t table at the exact integer the variances give", () => {
    const rounded = compileMethodDraft(budget(ROUNDED_VEFF, PROBABILITY), {
      engine,
    });
    const rational = compileMethodDraft(
      budget(RATIONAL_VEFF, PROBABILITY, undefined, VARIANCES),
      { engine },
    );
    if (!rounded.ok || !rational.ok) throw new Error("compile failed");
    const run = (method: typeof rounded.method) =>
      executeCompiledMethod(method, { inputs: INPUTS }, { engine }).outputs;
    expect(run(rational.method).veff).toBe("8");
    expect(run(rational.method).k).toMatch(/^2\.3664194997430677/);
    expect(run(rounded.method).k).toMatch(/^2\.4288090822342/);
  });
});
