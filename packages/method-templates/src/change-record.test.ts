import { describe, expect, it } from "vitest";
import { compileMethodDraft } from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";

import stored from "./change-record.json";
import { TEMPLATE_REGISTRY } from "./index";

const engine = await loadMathEngine();

const record: unknown = stored;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function lastEntry(key: string): Record<string, unknown> | null {
  if (!isRecord(record) || !isRecord(record.templates)) return null;
  const entries = record.templates[key];
  if (!Array.isArray(entries)) return null;
  const last: unknown = entries.at(-1);
  return isRecord(last) ? last : null;
}

describe("the numerical change record of the templates (src/change-record.json)", () => {
  it.each(Object.entries(TEMPLATE_REGISTRY))(
    "%s: the figures of its own example (its primary result) are the last ones recorded, so a change to them needs an entry",
    (key, template) => {
      const compiled = compileMethodDraft(
        {
          ...template.buildDraft(),
          previewScenarios: [...template.previewScenarios],
        },
        { engine },
      );
      if (!compiled.ok) throw new Error(`${key} does not compile`);
      const primary = compiled.method.measurementModels.find(
        (candidate) => candidate.reporting?.role === "primary_result",
      );
      const results = compiled.previewResults[0]?.measurementModelResults ?? [];
      const model =
        results.find((candidate) => candidate.key === primary?.key) ??
        results[0];
      const [row] = Array.isArray(model?.result)
        ? model.result
        : model
          ? [model.result]
          : [];
      expect({
        templateVersion: template.templateVersion,
        scenario: template.previewScenarios[0]?.key,
        engine: compiled.method.engine.engineVersion,
        figures: {
          value: row?.value,
          u_c: row?.combinedStandardUncertainty,
          nu_eff: row?.effectiveDegreesOfFreedom,
          k: row?.coverageFactor,
          U: row?.expandedUncertainty,
        },
      }).toEqual({
        templateVersion: lastEntry(key)?.templateVersion,
        scenario: lastEntry(key)?.scenario,
        engine: lastEntry(key)?.engine,
        figures: lastEntry(key)?.figures,
      });
      expect(typeof lastEntry(key)?.change).toBe("string");
    },
    120_000,
  );
});
