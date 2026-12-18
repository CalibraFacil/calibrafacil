import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  runMethodPreview,
  type ExpectedFigure,
  type MethodPreviewResult,
} from "@calibra-facil/method-definition";
import { loadMathEngine, type ModelResult } from "@calibra-facil/math-engine";
import {
  compareDecimals,
  roundsToWrittenFigure,
  toExactDecimal,
} from "@calibra-facil/shared/decimal";

import { listTemplates } from "./registry";

const engine = await loadMathEngine();

const MODEL_FIGURES = {
  estimate: "value",
  standardUncertainty: "combinedStandardUncertainty",
  expandedUncertainty: "expandedUncertainty",
  coverageFactor: "coverageFactor",
  effectiveDegreesOfFreedom: "effectiveDegreesOfFreedom",
} as const satisfies Record<string, keyof ModelResult>;

type ModelFigure = keyof typeof MODEL_FIGURES;

function isModelFigure(value: string): value is ModelFigure {
  return Object.hasOwn(MODEL_FIGURES, value);
}

const MIN_ROUNDED_SIGNIFICANT_DIGITS = 12;

function significantDigits(written: string): number {
  const digits = written.replace(/^[-+]/, "").replace(".", "");
  return digits.replace(/^0+/, "").length;
}

function statedFigureProblem(actual: string, written: string): string | null {
  if (actual === "Infinity" || written === "Infinity") {
    return actual === written ? null : `stated ${written}, engine ${actual}`;
  }
  if (!roundsToWrittenFigure(actual, written)) {
    return `stated ${written}, engine ${actual}`;
  }
  const exactActual = toExactDecimal(actual);
  const exactWritten = toExactDecimal(written);
  const exact =
    exactActual !== null &&
    exactWritten !== null &&
    compareDecimals(exactActual, exactWritten) === 0;
  if (exact) return null;
  if (significantDigits(written) >= MIN_ROUNDED_SIGNIFICANT_DIGITS) return null;
  return `stated ${written} rounds the engine's ${actual} to ${significantDigits(written)} significant digits: write the exact value or at least ${MIN_ROUNDED_SIGNIFICANT_DIGITS} digits`;
}

function figures(expected: ExpectedFigure): string[] {
  return (Array.isArray(expected) ? expected : [expected]).map(String);
}

function formulaActual(
  preview: MethodPreviewResult,
  key: string,
): readonly string[] | null {
  const result = preview.formulaResults.find((item) => item.key === key);
  if (!result) return null;
  return Array.isArray(result.value) ? result.value : [result.value];
}

function modelActual(
  preview: MethodPreviewResult,
  key: string,
  figure: ModelFigure,
): readonly string[] | null {
  const result = preview.measurementModelResults.find(
    (item) => item.key === key,
  );
  if (!result) return null;
  const rows = Array.isArray(result.result) ? result.result : [result.result];
  return rows.map((row) => String(row[MODEL_FIGURES[figure]]));
}

function compareRows(
  actual: readonly string[] | null,
  expected: ExpectedFigure,
  where: string,
  problems: string[],
): void {
  if (actual === null) {
    problems.push(`${where}: the engine produced no such output`);
    return;
  }
  figures(expected).forEach((written, row) => {
    const value = actual[row];
    if (value === undefined) {
      problems.push(`${where}[${row}]: no row ${row} in the engine's result`);
      return;
    }
    const problem = statedFigureProblem(value, written);
    if (problem) problems.push(`${where}[${row}]: ${problem}`);
  });
}

describe("every number a template states is the engine's", () => {
  for (const template of listTemplates()) {
    describe(template.key, () => {
      const compiled = compileMethodDraft(template.buildDraft(), {
        engine,
        previewScenarios: [...template.previewScenarios],
        includePreviewScenariosInFingerprint: false,
      });
      if (!compiled.ok) {
        it("compiles", () => {
          expect(compiled.diagnostics).toEqual([]);
        });
        return;
      }
      const previews = new Map(
        template.previewScenarios.map((scenario) => [
          scenario.key,
          runMethodPreview(compiled.method, scenario, { engine }),
        ]),
      );

      for (const scenario of template.previewScenarios) {
        it(`scenario ${scenario.key}: every expected figure`, () => {
          const preview = previews.get(scenario.key);
          expect(preview).toBeDefined();
          if (!preview) return;
          const problems: string[] = [];
          for (const [key, expected] of Object.entries(
            scenario.expected?.formulas ?? {},
          )) {
            compareRows(
              formulaActual(preview, key),
              expected,
              `formulas.${key}`,
              problems,
            );
          }
          for (const [key, model] of Object.entries(
            scenario.expected?.measurementModels ?? {},
          )) {
            for (const [figure, expected] of Object.entries(model)) {
              if (!isModelFigure(figure) || expected === undefined) continue;
              compareRows(
                modelActual(preview, key, figure),
                expected,
                `measurementModels.${key}.${figure}`,
                problems,
              );
            }
          }
          expect(problems).toEqual([]);
        });
      }

      const worked = template.governance?.workedExample;
      if (!worked) return;
      it("worked example: every stated figure", () => {
        const preview = previews.get(worked.scenarioKey);
        expect(preview, `scenario ${worked.scenarioKey}`).toBeDefined();
        if (!preview) return;
        const problems: string[] = [];
        for (const [name, written] of Object.entries(worked.expected)) {
          const [key = "", figure] = name.split(".");
          const actual =
            figure === undefined
              ? formulaActual(preview, key)
              : isModelFigure(figure)
                ? modelActual(preview, key, figure)
                : null;
          compareRows(actual, written, name, problems);
        }
        expect(problems).toEqual([]);
      });

      it("worked example: its source states no figure outside `expected`", () => {
        expect(worked.source).not.toMatch(/=/);
      });
    });
  }
});
