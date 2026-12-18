import { describe, expect, it } from "vitest";
import { classEqual, libmDiffEqual, libmEqual, numericDeviation, wireEqual } from "../compare.js";
import { classOf } from "../corpus.js";
import { dispatch, InvalidRequestError, INTERNAL_OPS, PUBLIC_OPS, type WireRequest } from "../dispatch.js";
import { Rng } from "../rng.js";

function run(request: WireRequest): unknown {
  return dispatch(JSON.parse(JSON.stringify(request)) as WireRequest);
}

describe("dispatch", () => {
  it("answers the example of the README", () => {
    const response = run({ op: "engine.evaluateFormula", engine: { numericMode: "decimal" }, args: ["a + b", { a: "0.1", b: "0.2" }] }) as { ok: boolean; value: { value: string; valueText: string } };
    expect(response.ok).toBe(true);
    expect(response.value.value).toBe("0.3");
    expect(response.value.valueText).toBe("0.3");
  });

  it("answers a CalculationEngineError with its code and message, and no details key when it has none", () => {
    const response = run({ op: "engine.evaluateFormula", args: ["1 / x", { x: "0" }] });
    expect(response).toEqual({ ok: false, error: { code: "ERR_DIVISION_BY_ZERO", message: "Division by zero is not allowed." } });
  });

  it("encodes the details of an error with TJSON", () => {
    const response = run({ op: "erf", args: [{ $js: "NaN" }] }) as { error: { details: unknown } };
    expect(response.error.details).toEqual({ path: "x", value: "NaN" });
    const bad = run({ op: "normalizeEngineOptions", args: [{ decimalPrecision: { $js: "-0" } }] }) as { ok: boolean };
    expect(bad.ok).toBe(false);
  });

  it("answers anything else that was thrown with the name of its class and no code", () => {
    const response = run({ op: "internal.numberInputText", args: [{ $js: "undefined" }] }) as { ok: boolean; error: { name: string; code?: string } };
    expect(response.ok).toBe(false);
    expect(response.error.name).toBe("TypeError");
    expect(response.error.code).toBeUndefined();
  });

  it("quotes a symbol with its description in the details of an error", () => {
    const quoted = (description?: string) => {
      const symbol = description === undefined ? { $js: "symbol" } : { $js: "symbol", description };
      return run({ op: "engine.evaluateFormula", args: ["a + 1", { a: symbol }] }) as { error: { code: string; details: { value: string } } };
    };
    expect(quoted("desc").error.code).toBe("INVALID_NUMERIC_INPUT");
    expect(quoted("desc").error.details.value).toBe("Symbol(desc)");
    expect(quoted("").error.details.value).toBe("Symbol()");
    expect(quoted().error.details.value).toBe("Symbol()");
    expect(quoted("caf\u00e9 \u{1f600}").error.details.value).toBe("Symbol(caf\u00e9 \u{1f600})");
  });

  it("writes a class instance with fields as a record in canonical JSON", () => {
    const fields = { $js: "object", tag: "Object", entries: [["b", 1], ["a", { $js: "object", tag: "Object", entries: [["z", "x"]] }], ["u", { $js: "undefined" }]] };
    expect(run({ op: "canonicalJson", args: [fields] })).toEqual({ ok: true, value: '{"a":{"z":"x"},"b":1}' });
    expect(run({ op: "canonicalJson", args: [{ $js: "object", tag: "Object" }] })).toEqual({ ok: true, value: "{}" });
    expect(run({ op: "canonicalJson", args: [{ $js: "object", tag: "Date", entries: [["x", 1]] }] })).toMatchObject({ error: { code: "ERR_INVALID_INPUT", details: { valueType: "Date" } } });
    const fingerprint = run({ op: "fingerprintCanonical", args: [fields] }) as { ok: boolean; value: unknown };
    const plain = run({ op: "fingerprintCanonical", args: [{ a: { z: "x" }, b: 1 }] }) as { ok: boolean; value: unknown };
    expect(fingerprint.ok).toBe(true);
    expect(fingerprint).toEqual(plain);
  });

  it("refuses a non-enumerable accessor property, which no enumeration of keys would reveal", () => {
    const hidden = { $js: "accessor", enumerable: false };
    expect(run({ op: "engine.evaluateFormula", args: ["a + 1", { a: "1", g: hidden }] })).toMatchObject({
      error: { code: "INVALID_FORMULA_INPUTS", message: "Accessor properties are not accepted in input objects.", details: { path: "inputs.g", key: "g" } },
    });
    expect(run({ op: "normalizeEngineOptions", args: [{ g: hidden }] })).toMatchObject({ error: { code: "ERR_INVALID_OPTIONS", details: { path: "options.g", key: "g" } } });
    expect(run({ op: "normalizeEngineOptions", args: [{ $js: "record", entries: [["decimalPrecision", 8], ["$js", hidden]] }] })).toMatchObject({
      error: { code: "ERR_INVALID_OPTIONS", details: { path: "options.$js", key: "$js" } },
    });
    expect(run({ op: "normalizeEngineOptions", args: [{ decimalPrecision: 8 }] })).toMatchObject({ ok: true });
  });

  it("passes a trailing argument only when the request has it", () => {
    expect(run({ op: "assertSupportedTypeBDistribution", args: [5] })).toMatchObject({ error: { details: { path: "distribution" } } });
    expect(run({ op: "assertSupportedTypeBDistribution", args: [5, "p"] })).toMatchObject({ error: { details: { path: "p" } } });
    expect(run({ op: "normalizeEngineOptions", args: [] })).toMatchObject({ ok: true });
    expect(run({ op: "normalizeEngineOptions", args: [{ $js: "undefined" }] })).toMatchObject({ ok: true });
  });

  it("creates the engine from `engine` when the key is there, and with no argument when it is not", () => {
    const withNumber = run({ op: "engine.evaluateFormula", engine: { numericMode: "number" }, args: ["0.1 + 0.2", {}] }) as { value: { value: number } };
    expect(withNumber.value.value).toBe(0.30000000000000004);
    const withDefault = run({ op: "engine.evaluateFormula", args: ["0.1 + 0.2", {}] }) as { value: { value: string } };
    expect(withDefault.value.value).toBe("0.3");
    expect(run({ op: "engine.evaluateFormula", engine: 5, args: ["1", {}] })).toMatchObject({ error: { code: "ERR_INVALID_OPTIONS" } });
  });

  it("maps compileFormula to its metadata and its AST", () => {
    const response = run({ op: "engine.compileFormula", args: ["x + 1"] }) as { value: { metadata: { formulaText: string; variables: string[] }; ast: { kind: string } } };
    expect(response.value.metadata.formulaText).toBe("x + 1");
    expect(response.value.metadata.variables).toEqual(["x"]);
    expect(response.value.ast.kind).toBe("BinaryExpression");
  });

  it("builds exact values from {n, d} in lowest terms", () => {
    expect(run({ op: "internal.decimal.op", args: ["mul", { n: "1", d: "3" }, { n: "3", d: "7" }] })).toEqual({ ok: true, value: { n: "1", d: "7" } });
    expect(run({ op: "internal.decimal.op", args: ["add", { n: "4", d: "6" }, { n: "1", d: "-3" }] })).toEqual({ ok: true, value: { n: "1", d: "3" } });
    expect(run({ op: "internal.decimal.op", args: ["powInteger", { n: "2", d: "3" }, "-3"] })).toEqual({ ok: true, value: { n: "27", d: "8" } });
    expect(run({ op: "internal.decimal.op", args: ["toCanonicalString", { n: "1", d: "3" }, 5] })).toEqual({ ok: true, value: "0.33333" });
    expect(run({ op: "internal.decimal.op", args: ["toCanonicalString", { n: "1", d: "3" }] })).toEqual({ ok: true, value: "0.3333333333333333" });
    expect(run({ op: "internal.decimal.op", args: ["add", { n: "1", d: "0" }, { n: "1", d: "1" }] })).toMatchObject({ error: { code: "ERR_DIVISION_BY_ZERO" } });
  });

  it("takes limits as given and the defaults when they are absent", () => {
    expect(run({ op: "internal.tokenizeFormula", args: ["x + 1"] })).toMatchObject({ ok: true });
    expect(run({ op: "internal.tokenizeFormula", args: ["x + 1", { maxExpressionLength: 3, maxAstDepth: 5, maxAstNodes: 5, maxIdentifierLength: 5, maxNumberLiteralLength: 5, maxExponentMagnitude: 5 }] })).toMatchObject({ error: { code: "ERR_EXPRESSION_TOO_LONG" } });
  });

  it("turns allowedVariables of validateAst into a Set", () => {
    const ast = { kind: "Variable", name: "x" };
    const limits = { maxExpressionLength: 100, maxAstDepth: 10, maxAstNodes: 10, maxIdentifierLength: 10, maxNumberLiteralLength: 10, maxExponentMagnitude: 5 };
    expect(run({ op: "internal.validateAst", args: [ast, limits, { allowedVariables: ["x"] }] })).toEqual({ ok: true, value: { nodeCount: 1, depth: 1, variables: ["x"] } });
    expect(run({ op: "internal.validateAst", args: [ast, limits, { allowedVariables: ["y"] }] })).toMatchObject({ error: { code: "ERR_UNKNOWN_IDENTIFIER" } });
  });

  it("answers canonicalNumber with a number backend of the given precision", () => {
    expect(run({ op: "internal.canonicalNumber", args: [0.1, 5] })).toEqual({ ok: true, value: "0.1" });
    expect(run({ op: "internal.canonicalNumber", args: [1 / 3, 5] })).toEqual({ ok: true, value: "0.33333" });
    expect(run({ op: "internal.canonicalNumber", args: [1e21, 21] })).toEqual({ ok: true, value: "1e21" });
  });

  it("refuses a request that is not one", () => {
    expect(() => dispatch({ op: "nope", args: [] })).toThrow(InvalidRequestError);
    expect(() => dispatch({ op: "mean", args: "x" } as unknown as WireRequest)).toThrow(InvalidRequestError);
    expect(() => dispatch({ op: "internal.decimal.op", args: ["add", { n: "x", d: "1" }, { n: "1", d: "1" }] })).toThrow(InvalidRequestError);
    expect(() => dispatch({ op: "internal.elementary", args: ["sin", 1] })).toThrow(InvalidRequestError);
  });

  it("serves every op of the README", () => {
    expect([...PUBLIC_OPS].sort()).toEqual(
      [
        "engine.compileFormula",
        "engine.evaluateFormula",
        "engine.evaluateMeasurementModel",
        "normalizeEngineOptions",
        "typeAFromRepeatedObservations",
        "typeBStandardUncertainty",
        "assertSupportedTypeBDistribution",
        "mean",
        "sampleStandardDeviation",
        "standardUncertaintyOfMean",
        "erf",
        "logGamma",
        "normalQuantile",
        "regularizedIncompleteBeta",
        "studentTCdf",
        "studentTQuantile",
        "coverageFactorForProbability",
        "welchSatterthwaiteDegreesOfFreedom",
        "generalizedWelchSatterthwaiteDegreesOfFreedom",
        "canonicalJson",
        "fingerprintCanonical",
        "fingerprintText",
        "stableHash",
      ].sort(),
    );
    expect([...INTERNAL_OPS].sort()).toEqual(
      [
        "internal.validateNumericString",
        "internal.numberInputText",
        "internal.roundTripsThroughDouble",
        "internal.canonicalRoundTripNumber",
        "internal.canonicalNumber",
        "internal.elementary",
        "internal.decimal.parse",
        "internal.decimal.fromNumber",
        "internal.decimal.op",
        "internal.tokenizeFormula",
        "internal.parseFormula",
        "internal.validateAst",
        "internal.symbolicDerivative",
        "internal.numericalDerivative",
        "internal.correlationMatrixDefect",
      ].sort(),
    );
  });
});

describe("the classes of a case", () => {
  const okResponse = { ok: true, value: {} } as const;
  const formulaClass = (formula: string, mode?: "number" | "decimal") =>
    classOf({ op: "engine.evaluateFormula", ...(mode === undefined ? {} : { engine: { numericMode: mode } }), args: [formula, {}] }, okResponse);

  it("puts a formula that calls a function of Math in libm, in both modes", () => {
    for (const formula of ["sin(x)", "1 + atan(x) * 2", "cos(x)", "tan(x)", "asin(x)", "acos(x)"]) {
      expect(formulaClass(formula)).toBe("libm");
      expect(formulaClass(formula, "number")).toBe("libm");
    }
  });

  it("puts a power in libm in number mode, and in decimal mode only when the exponent is not an integer literal", () => {
    for (const formula of ["x ^ 2", "x ^ -2", "x ^ - + 3", "2 ^ 10"]) {
      expect(formulaClass(formula)).toBeUndefined();
      expect(formulaClass(formula, "decimal")).toBeUndefined();
      expect(formulaClass(formula, "number")).toBe("libm");
    }
    for (const formula of ["x ^ 0.5", "x ^ y", "x ^ (1 + 1)"]) {
      expect(formulaClass(formula)).toBe("libm");
      expect(formulaClass(formula, "decimal")).toBe("libm");
      expect(formulaClass(formula, "number")).toBe("libm");
    }
  });

  it("leaves the other functions, a formula that does not parse and a name in text out", () => {
    for (const mode of [undefined, "number"] as const) {
      expect(formulaClass("exp(x) + log(x) + sqrt(x) + log10(x)", mode)).toBeUndefined();
      expect(formulaClass("(", mode)).toBeUndefined();
      expect(formulaClass("sin", mode)).toBeUndefined();
      expect(formulaClass("sin_x + cos", mode)).toBeUndefined();
    }
    expect(classOf({ op: "engine.evaluateFormula", args: [5, {}] }, okResponse)).toBeUndefined();
  });

  it("takes the mode from the engine options, decimal when absent or not number", () => {
    const request = (engine: unknown) => ({ op: "engine.evaluateFormula", engine, args: ["x ^ 2", {}] });
    expect(classOf(request({ numericMode: "number" }), okResponse)).toBe("libm");
    expect(classOf(request({ numericMode: "decimal" }), okResponse)).toBeUndefined();
    expect(classOf(request({}), okResponse)).toBeUndefined();
    expect(classOf(request(null), okResponse)).toBeUndefined();
    expect(classOf(request(undefined), okResponse)).toBeUndefined();
  });

  it("puts a model in libm like a formula, and in libm-diff when the reference took a difference of values of Math", () => {
    const model = (formula: string, engine?: unknown) => ({
      op: "engine.evaluateMeasurementModel",
      ...(engine === undefined ? {} : { engine }),
      args: [{ formula, quantities: {} }],
    });
    const withDiagnostics = (...codes: string[]) => ({ ok: true, value: { diagnostics: codes.map((code) => ({ code, severity: "info" })) } }) as const;
    expect(classOf(model("cos(a)"), okResponse)).toBe("libm");
    expect(classOf(model("a ^ 2"), okResponse)).toBeUndefined();
    expect(classOf(model("a ^ 2", { numericMode: "number" }), okResponse)).toBe("libm");
    for (const code of ["SENSITIVITY_NUMERICAL_FALLBACK", "LINEARIZATION_SECOND_ORDER_SIGNIFICANT"]) {
      expect(classOf(model("cos(a)"), withDiagnostics("OTHER", code))).toBe("libm-diff");
      expect(classOf(model("a ^ 2"), withDiagnostics(code))).toBe("libm-diff");
      expect(classOf(model("a ^ 2", { numericMode: "number" }), withDiagnostics(code))).toBe("libm-diff");
      expect(classOf(model("a * b"), withDiagnostics(code))).toBeUndefined();
      expect(classOf(model("cos(a)"), { ok: false, error: { code, message: "x" } })).toBe("libm");
    }
    expect(classOf(model("cos(a)"), withDiagnostics("OTHER"))).toBe("libm");
    expect(classOf(model("cos(a)"), { ok: true, value: { diagnostics: "SENSITIVITY_NUMERICAL_FALLBACK" } })).toBe("libm");
    expect(classOf({ op: "engine.evaluateMeasurementModel", args: [{ formula: "(", quantities: {} }] }, withDiagnostics("SENSITIVITY_NUMERICAL_FALLBACK"))).toBeUndefined();
  });

  it("puts a numerical derivative of a function of Math or a power in libm-diff, in any mode", () => {
    const call = { kind: "CallExpression", functionName: "tan", args: [{ kind: "Variable", name: "x" }] };
    const square = { kind: "BinaryExpression", operator: "^", left: { kind: "Variable", name: "x" }, right: { kind: "NumberLiteral", raw: "2", value: "2" } };
    const product = { kind: "BinaryExpression", operator: "*", left: { kind: "Variable", name: "x" }, right: { kind: "Variable", name: "x" } };
    const derivative = (ast: unknown, engine?: unknown) => ({ op: "internal.numericalDerivative", ...(engine === undefined ? {} : { engine }), args: [ast, "x", { x: 1 }, {}] });
    expect(classOf(derivative(call), okResponse)).toBe("libm-diff");
    expect(classOf(derivative(square), okResponse)).toBe("libm-diff");
    expect(classOf(derivative(square, { numericMode: "number" }), okResponse)).toBe("libm-diff");
    expect(classOf(derivative(product), okResponse)).toBeUndefined();
    expect(classOf(derivative("not an ast"), okResponse)).toBeUndefined();
  });

  it("gives no class to the ops that compute nothing with Math", () => {
    const ast = { kind: "CallExpression", functionName: "sin", args: [{ kind: "Variable", name: "x" }] };
    expect(classOf({ op: "engine.compileFormula", args: ["sin(x)"] }, okResponse)).toBeUndefined();
    expect(classOf({ op: "internal.parseFormula", args: ["sin(x)", {}] }, okResponse)).toBeUndefined();
    expect(classOf({ op: "internal.symbolicDerivative", args: [ast, "x"] }, okResponse)).toBeUndefined();
    expect(classOf({ op: "internal.elementary", args: ["exp", 1] }, okResponse)).toBeUndefined();
  });
});

describe("equality of responses", () => {
  it("ignores the order of keys and a property written as undefined, not the order of an array", () => {
    expect(wireEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(wireEqual({ a: 1, b: { $js: "undefined" } }, { a: 1 })).toBe(true);
    expect(wireEqual([1, 2], [2, 1])).toBe(false);
    expect(wireEqual([{ $js: "undefined" }], [])).toBe(false);
    expect(wireEqual(0.1, 0.1 + Number.EPSILON)).toBe(false);
  });

  it("compares libm cases within 4 units in the last place, decimal texts as doubles and other texts not at all", () => {
    const base = { ok: true, value: { value: 1, text: "1" } } as const;
    expect(libmEqual(base, { ok: true, value: { value: 1 + 4 * Number.EPSILON, text: "1" } })).toBe(true);
    expect(libmEqual(base, { ok: true, value: { value: 1 + 8 * Number.EPSILON, text: "1" } })).toBe(false);
    expect(libmEqual(base, { ok: true, value: { value: 1, text: "1.0000000000000009" } })).toBe(true);
    expect(libmEqual(base, { ok: true, value: { value: 1, text: "1.000000000000002" } })).toBe(false);
    expect(libmEqual(base, { ok: true, value: { value: 1, text: "sha256:ab" } })).toBe(false);
    expect(libmEqual({ ok: true, value: "sha256:ab" }, { ok: true, value: "sha256:cd" })).toBe(true);
    expect(libmEqual({ ok: true, value: "Infinity" }, { ok: true, value: "-Infinity" })).toBe(true);
    expect(libmEqual({ ok: true, value: 1 }, { ok: true, value: "1" })).toBe(false);
    expect(libmEqual({ ok: false, error: { code: "A", message: "x" } }, { ok: false, error: { code: "A", message: "y" } })).toBe(true);
    expect(libmEqual({ ok: false, error: { code: "A", message: "x" } }, { ok: false, error: { code: "B", message: "x" } })).toBe(false);
    expect(libmEqual(base, { ok: false, error: { code: "A", message: "x" } })).toBe(false);
  });

  it("compares libm-diff cases within 4 units in the last place or a relative 1e-6", () => {
    const base = { ok: true, value: { slope: 2, text: "2", note: "a", list: [1, 100] } } as const;
    const near = (slope: number, text: string, list: number[] = [1, 100]) => ({ ok: true, value: { slope, text, note: "b", list } }) as const;
    expect(libmDiffEqual(base, near(2 * (1 + 9e-7), "2.0000018"))).toBe(true);
    expect(libmDiffEqual(base, near(2 * (1 + 2e-6), "2"))).toBe(false);
    expect(libmDiffEqual(base, near(2, "2.000004"))).toBe(false);
    expect(libmDiffEqual(base, near(2, "2", [1 + 9e-7, 100 - 9e-5]))).toBe(true);
    expect(libmDiffEqual(base, near(2, "2", [1 + 3e-6, 100]))).toBe(false);
    expect(libmDiffEqual(base, near(2, "2", [1]))).toBe(false);
    expect(libmEqual(base, near(2 * (1 + 9e-7), "2"))).toBe(false);
    expect(libmDiffEqual({ ok: true, value: 0 }, { ok: true, value: 1e-300 })).toBe(false);
    expect(libmDiffEqual({ ok: true, value: Number.NaN }, { ok: true, value: Number.NaN })).toBe(true);
    expect(libmDiffEqual({ ok: true, value: Number.NaN }, { ok: true, value: 1 })).toBe(false);
    expect(libmDiffEqual({ ok: true, value: Infinity }, { ok: true, value: Infinity })).toBe(true);
    expect(libmDiffEqual({ ok: true, value: Infinity }, { ok: true, value: 1 })).toBe(false);
    expect(libmDiffEqual({ ok: false, error: { code: "A", message: "x" } }, { ok: false, error: { code: "A", message: "y" } })).toBe(true);
    expect(libmDiffEqual({ ok: false, error: { code: "A", message: "x" } }, { ok: false, error: { code: "B", message: "x" } })).toBe(false);
    expect(libmDiffEqual(base, { ok: false, error: { code: "A", message: "x" } })).toBe(false);
  });

  it("takes the comparison of a class by its name and measures the deviation between two responses", () => {
    const expected = { ok: true, value: { a: 1, text: "2" } } as const;
    const actual = { ok: true, value: { a: 1 + 2 * Number.EPSILON, text: "2.000002" } } as const;
    expect(classEqual("libm", expected, actual)).toBe(false);
    expect(classEqual("libm-diff", expected, actual)).toBe(true);
    const deviation = numericDeviation(expected, actual);
    expect(deviation.maxUlps).toBeGreaterThan(1000n);
    expect(deviation.maxRelative).toBeCloseTo(1e-6, 9);
    expect(numericDeviation(expected, expected)).toEqual({ maxUlps: 0n, maxRelative: 0 });
  });
});

describe("the generator of pseudo-random numbers", () => {
  it("gives the same stream for the same seed and another for another", () => {
    const a = new Rng("seed");
    const b = new Rng("seed");
    const c = new Rng("other");
    const first = Array.from({ length: 5 }, () => a.u32());
    expect(Array.from({ length: 5 }, () => b.u32())).toEqual(first);
    expect(Array.from({ length: 5 }, () => c.u32())).not.toEqual(first);
  });

  it("is pinned: a change of the algorithm would move every generated case", () => {
    const rng = new Rng("calibra");
    expect([rng.u32(), rng.u32(), rng.u32()]).toEqual([2611484968, 2538574062, 709219636]);
  });
});
