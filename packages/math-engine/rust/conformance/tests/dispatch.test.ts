import { describe, expect, it } from "vitest";
import { wireEqual, libmEqual } from "../compare.js";
import { classOf } from "../corpus.js";
import { dispatch, InvalidRequestError, INTERNAL_OPS, PUBLIC_OPS, type WireRequest } from "../dispatch.js";
import { requestUsesLibm } from "../libm.js";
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

describe("the libm class", () => {
  const ops = (formula: string) => requestUsesLibm("engine.evaluateFormula", [formula, {}]);

  it("is decided on the parsed formula", () => {
    expect(ops("sin(x)")).toBe(true);
    expect(ops("1 + atan(x) * 2")).toBe(true);
    expect(ops("x ^ 0.5")).toBe(true);
    expect(ops("x ^ y")).toBe(true);
    expect(ops("x ^ (1 + 1)")).toBe(true);
    expect(ops("x ^ 2")).toBe(false);
    expect(ops("x ^ -2")).toBe(false);
    expect(ops("x ^ - + 3")).toBe(false);
    expect(ops("exp(x) + log(x) + sqrt(x) + log10(x)")).toBe(false);
    expect(ops("(")).toBe(false);
    expect(ops("sin")).toBe(false);
  });

  it("does not take a name in text for a call", () => {
    expect(requestUsesLibm("engine.evaluateFormula", ["sin_x + cos", { sin_x: 1, cos: 2 }])).toBe(false);
  });

  it("covers models, and numerical but not symbolic derivatives, compile and the parser", () => {
    expect(requestUsesLibm("engine.evaluateMeasurementModel", [{ formula: "cos(a)", quantities: {} }])).toBe(true);
    expect(requestUsesLibm("engine.compileFormula", ["sin(x)"])).toBe(false);
    expect(requestUsesLibm("internal.parseFormula", ["sin(x)", {}])).toBe(false);
    const ast = { kind: "CallExpression", functionName: "tan", args: [{ kind: "Variable", name: "x" }] };
    expect(requestUsesLibm("internal.numericalDerivative", [ast, "x", { x: 1 }, {}])).toBe(true);
    expect(requestUsesLibm("internal.symbolicDerivative", [ast, "x"])).toBe(false);
    expect(classOf({ op: "engine.evaluateFormula", args: ["sin(x)", {}] })).toBe("libm");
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

  it("compares libm cases within 4 units in the last place and leaves texts out", () => {
    const base = { ok: true, value: { value: 1, text: "1" } } as const;
    expect(libmEqual(base, { ok: true, value: { value: 1 + 4 * Number.EPSILON, text: "other" } })).toBe(true);
    expect(libmEqual(base, { ok: true, value: { value: 1 + 8 * Number.EPSILON, text: "1" } })).toBe(false);
    expect(libmEqual({ ok: false, error: { code: "A", message: "x" } }, { ok: false, error: { code: "A", message: "y" } })).toBe(true);
    expect(libmEqual({ ok: false, error: { code: "A", message: "x" } }, { ok: false, error: { code: "B", message: "x" } })).toBe(false);
    expect(libmEqual(base, { ok: false, error: { code: "A", message: "x" } })).toBe(false);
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
