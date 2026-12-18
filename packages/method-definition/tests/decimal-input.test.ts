import { describe, expect, it } from "vitest";
import {
  compareDecimals,
  compileMethodDraft,
  executeCompiledMethod,
  isIntegerDecimal,
  readDecimal,
  roundsToWrittenFigure,
  type MethodDraft,
} from "../src";
import { engine, validDraft } from "./support";

const LOOSE: readonly (string | number)[] = [
  " 1 ",
  "+5",
  ".5",
  "5.",
  "0x10",
  "NaN",
  "1,5",
  Number.NaN,
  Number.POSITIVE_INFINITY,
  "",
  "1e99999",
];

const draft: MethodDraft = validDraft({
  inputs: [
    { kind: "scalar", key: "indication", label: "Indicação", required: true },
    {
      kind: "scalar",
      key: "reference",
      label: "Referência",
      required: false,
      defaultValue: 0,
    },
    {
      kind: "repeated_observation",
      key: "readings",
      label: "Leituras",
      minCount: 1,
      required: false,
    },
    {
      kind: "table",
      key: "points",
      label: "Pontos",
      columns: [{ key: "value", label: "Valor", type: "number" }],
    },
  ],
  formulas: [
    {
      key: "error",
      label: "Erro",
      expression: "indication - reference",
      required: true,
    },
  ],
  acceptanceCriteria: [],
  previewScenarios: [],
});

const compiled = compileMethodDraft(draft, { engine });
if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
const method = compiled.method;

describe("strict decimal input", () => {
  it.each(LOOSE.filter((value) => value !== ""))(
    "refuses %j in a scalar input, naming the field",
    (value) => {
      const execution = executeCompiledMethod(
        method,
        { inputs: { indication: value } },
        { engine },
      );
      const refusal = execution.diagnostics.find(
        (item) => item.path === "inputs.indication",
      );
      expect(refusal?.code).toBe("PREVIEW_INPUT_NOT_DECIMAL");
      expect(refusal?.severity).toBe("error");
      expect(refusal?.details?.reason).toEqual(expect.any(String));
      expect(execution.ok).toBe(false);
    },
  );

  it.each([" 1 ", "+5", ".5", "5.", "0x10", "NaN", "1,5"])(
    "refuses %j in a table cell and in an observation",
    (value) => {
      const execution = executeCompiledMethod(
        method,
        {
          inputs: {
            indication: "1",
            points: [{ value: "2" }, { value }],
            readings: ["1", value],
          },
        },
        { engine },
      );
      expect(
        execution.diagnostics.map((item) => [item.code, item.path]),
      ).toEqual(
        expect.arrayContaining([
          ["PREVIEW_TABLE_CELL_NOT_DECIMAL", "inputs.points.1.value"],
          ["PREVIEW_OBSERVATION_NOT_DECIMAL", "inputs.readings.1"],
        ]),
      );
    },
  );

  it("reads JSON numbers as the digits they print and text as written", () => {
    expect(readDecimal(0.1)).toEqual({ ok: true, text: "0.1" });
    expect(readDecimal("0.50")).toEqual({ ok: true, text: "0.5" });
    expect(readDecimal("-1.5E+3")).toEqual({ ok: true, text: "-1500" });
    expect(readDecimal(" 1 ")).toEqual({ ok: false, reason: "syntax" });
    expect(readDecimal(Number.NaN)).toEqual({
      ok: false,
      reason: "not_finite",
    });
    expect(readDecimal(true)).toEqual({ ok: false, reason: "not_a_number" });
    expect(readDecimal("1e4932")).toEqual({ ok: false, reason: "exponent" });
  });

  it("compares decimals exactly, whatever their spelling", () => {
    expect(compareDecimals("1.50", "1.5")).toBe(0);
    expect(compareDecimals("1e-2", "0.01")).toBe(0);
    expect(
      compareDecimals("100000000000000000000.1", "100000000000000000000.2"),
    ).toBe(-1);
    expect(compareDecimals("-2", "-10")).toBe(1);
    expect(compareDecimals("1E+40", "9.999E+39")).toBe(1);
    expect(() => compareDecimals("NaN", "1")).toThrow(RangeError);
  });

  it("tells integers exactly", () => {
    expect(isIntegerDecimal("10")).toBe(true);
    expect(isIntegerDecimal("1.000")).toBe(true);
    expect(isIntegerDecimal("1E+40")).toBe(true);
    expect(isIntegerDecimal("1.5")).toBe(false);
    expect(isIntegerDecimal("1E-1")).toBe(false);
  });

  it("matches an expected figure when the result rounds to it at the digits written", () => {
    expect(
      roundsToWrittenFigure(
        "0.0577350269189625764509148780502",
        "0.05773502691896258",
      ),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(
        "0.0577350269189625764509148780502",
        "0.0577350269189626",
      ),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(
        "0.0577350269189625764509148780502",
        "0.05773502691896257",
      ),
    ).toBe(false);
    expect(roundsToWrittenFigure("2.5", "2")).toBe(true);
    expect(roundsToWrittenFigure("3.5", "4")).toBe(true);
    expect(roundsToWrittenFigure("2", "2.000")).toBe(true);
    expect(roundsToWrittenFigure("2.0004", "2.000")).toBe(true);
    expect(roundsToWrittenFigure("2.0005", "2.000")).toBe(true);
    expect(roundsToWrittenFigure("2.0015", "2.001")).toBe(false);
    expect(roundsToWrittenFigure("-0.15", "-0.2")).toBe(true);
  });
});
