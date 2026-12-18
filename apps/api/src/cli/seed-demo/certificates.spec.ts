import { certificateResultGaps } from "@calibra-facil/jobs-core/certificate/layout-data";
import {
  compileMethodDraft,
  engineCoverageFactorOf,
  runOfficialExecution,
} from "@calibra-facil/method-definition";
import { listTemplates } from "@calibra-facil/method-templates";
import type { MethodTemplateLanguage } from "@calibra-facil/schemas";
import { describe, expect, it } from "vitest";

import { testMethodEngine as engine } from "../../../test/method-engine";
import { buildExecutionData } from "./job-data";
import { createRng } from "./prng";

const SEEDED = [
  ["weighing-instrument", { capacity: 220, resolution: 0.0001 }],
  ["weighing-instrument", { capacity: 30000, resolution: 1 }],
  ["electrical-indication", {}],
  ["force-indication", {}],
  ["frequency-indication", {}],
] as const;

const METHOD_LANGUAGES = [
  "pt-BR",
  "en",
  "de",
  "pl",
  "it",
] as const satisfies ReadonlyArray<MethodTemplateLanguage>;

describe("every calibration the demo seed records can be approved with a true certificate", () => {
  for (const language of METHOD_LANGUAGES) {
    for (const [key, specs] of SEEDED) {
      it(`${key} ${JSON.stringify(specs)} with methods in ${language}`, () => {
        const template = listTemplates(language).find(
          (item) => item.key === key,
        );
        if (!template) throw new Error(`no template ${key}`);
        const compiled = compileMethodDraft(template.buildDraft(), { engine });
        if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
        for (let seed = 1; seed <= 12; seed += 1) {
          const { data } = buildExecutionData(key, specs, createRng(seed));
          const { execution, results } = runOfficialExecution(compiled.method, {
            data,
            dataFields: template.productDefinition.dataFields,
            calibrationPhases: null,
            engine,
          });
          expect(execution.ok).toBe(true);
          expect(
            certificateResultGaps(
              {
                methodSnapshot: {
                  methodId: 1,
                  methodName: template.defaultName,
                  methodVersion: 1,
                  dataFields: template.productDefinition.dataFields,
                  formulas: template.productDefinition.formulas,
                  measurementModels:
                    template.productDefinition.measurementModels,
                },
                data,
                results,
                assetSnapshot: null,
              },
              engineCoverageFactorOf(engine),
            ),
          ).toEqual([]);
        }
      });
    }
  }
});
