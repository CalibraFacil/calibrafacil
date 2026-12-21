import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  compileMethodDraft,
  executeCompiledMethod,
  fingerprintJson,
  fingerprintText,
  type MethodDraft,
} from "../src";
import { engine, validDraft } from "./support";

function reversedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reversedKeys);
  if (value === null || typeof value !== "object") return value;
  const entries = Object.entries(value);
  const reversed: Record<string, unknown> = {};
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry) reversed[entry[0]] = reversedKeys(entry[1]);
  }
  return reversed;
}

function modelDraft(
  standardUncertainty: string | number,
  estimate: string | number,
): MethodDraft {
  return validDraft({
    formulas: [],
    acceptanceCriteria: [],
    previewScenarios: [],
    measurementModels: [
      {
        key: "model",
        label: "Model",
        measurand: "y",
        expression: "x * c",
        coverageProbability: 0.95,
        degreesOfFreedomRule: "fractional",
        dominantContributionCoverage: "student_t",
        quantities: [
          {
            symbol: "x",
            source: { kind: "input", key: "indication" },
            uncertainty: { kind: "standard", standardUncertainty },
          },
          {
            symbol: "c",
            source: { kind: "constant", value: estimate },
            uncertainty: { kind: "rectangular", halfWidth: "0.001" },
          },
        ],
      },
    ],
  });
}

describe("canonical JSON (RFC 8785, numbers as decimal text)", () => {
  it("orders members by UTF-16 code units and escapes as the RFC says", () => {
    expect(
      canonicalJson({
        "\ufb33": 1,
        "\ud83d\ude00": 2,
        b: [true, null],
        a: 'q"\\\n\u0001é',
      }),
    ).toBe(
      '{"a":"q\\"\\\\\\n\\u0001é","b":[true,null],"\ud83d\ude00":"2","\ufb33":"1"}',
    );
  });

  it("writes every number as the canonical text of its exact value", () => {
    expect(
      canonicalJson({ a: 0.5, b: 100, c: 1e21, d: -0, e: 1e-7, f: 2.5e-3 }),
    ).toBe(
      '{"a":"0.5","b":"100","c":"1000000000000000000000","d":"0","e":"1E-7","f":"0.0025"}',
    );
  });

  it("leaves absent members out and refuses what JSON cannot carry", () => {
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":"1"}');
    expect(() => canonicalJson({ a: Number.NaN })).toThrow(TypeError);
    expect(() => canonicalJson({ a: "\ud800" })).toThrow(TypeError);
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    expect(() => canonicalJson(cycle)).toThrow(TypeError);
  });

  it("hashes the engine's own worked example to the engine's fingerprint", () => {
    const document = {
      op: "statistics.normalQuantile",
      input: { cumulativeProbability: "0.975" },
      contract: "1.0",
    };
    expect(canonicalJson(document)).toBe(
      '{"contract":"1.0","input":{"cumulativeProbability":"0.975"},"op":"statistics.normalQuantile"}',
    );
    expect(fingerprintText(canonicalJson(document), "x")).toBe(
      "x:42e7d1f0873128374b02e4caab64edb1d7d900b46754b5d79f38260dd0c01a9f",
    );
    expect(fingerprintJson(document, "x")).toBe(
      fingerprintJson(reversedKeys(document), "x"),
    );
  });
});

describe("method fingerprints", () => {
  it("do not depend on the order of members", () => {
    const forward = compileMethodDraft(modelDraft("0.1", 2), { engine });
    const backward = compileMethodDraft(reversedKeys(modelDraft("0.1", 2)), {
      engine,
    });
    expect(forward.ok && backward.ok).toBe(true);
    if (!forward.ok || !backward.ok) return;
    expect(backward.method.methodFingerprint).toBe(
      forward.method.methodFingerprint,
    );
  });

  it("do not depend on how a number is spelled", () => {
    const spelled = compileMethodDraft(modelDraft("0.50", "2.0"), { engine });
    const plain = compileMethodDraft(modelDraft(0.5, 2), { engine });
    expect(spelled.ok && plain.ok).toBe(true);
    if (!spelled.ok || !plain.ok) return;
    expect(spelled.method.methodFingerprint).toBe(
      plain.method.methodFingerprint,
    );
    const changed = compileMethodDraft(modelDraft(0.51, 2), { engine });
    expect(changed.ok && changed.method.methodFingerprint).not.toBe(
      plain.method.methodFingerprint,
    );
  });
});

describe("execution fingerprints", () => {
  const compiled = compileMethodDraft(modelDraft("0.1", 2), { engine });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const method = compiled.method;

  it("are composed from the engine's own fingerprints of each call", () => {
    const execution = executeCompiledMethod(
      method,
      { inputs: { indication: "10", reference: "0" } },
      { engine },
    );
    expect(execution.calls).toHaveLength(1);
    const [call] = execution.calls;
    if (!call || "refused" in call) throw new Error("call expected");
    expect(execution.inputFingerprint).toBe(
      fingerprintJson(
        {
          contract: "1.2",
          methodFingerprint: method.methodFingerprint,
          calls: [call.inputFingerprint],
        },
        "execution-input",
      ),
    );
    expect(execution.resultFingerprint).toBe(
      fingerprintJson(
        {
          inputFingerprint: execution.inputFingerprint,
          calls: [call.resultFingerprint],
          criteria: [],
          diagnostics: [],
        },
        "execution-result",
      ),
    );
  });

  it("do not depend on how the operator spelled a number", () => {
    const a = executeCompiledMethod(
      method,
      { inputs: { indication: "10.50", reference: "0" } },
      { engine },
    );
    const b = executeCompiledMethod(
      method,
      { inputs: { indication: 10.5, reference: 0 } },
      { engine },
    );
    const c = executeCompiledMethod(
      method,
      { inputs: { indication: "1.05e1", reference: "0" } },
      { engine },
    );
    expect(b.inputFingerprint).toBe(a.inputFingerprint);
    expect(c.inputFingerprint).toBe(a.inputFingerprint);
    expect(b.resultFingerprint).toBe(a.resultFingerprint);
    const other = executeCompiledMethod(
      method,
      { inputs: { indication: "10.51", reference: "0" } },
      { engine },
    );
    expect(other.inputFingerprint).not.toBe(a.inputFingerprint);
  });
});
