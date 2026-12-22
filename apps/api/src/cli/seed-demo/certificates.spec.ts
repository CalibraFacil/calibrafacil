import { certificateResultGaps } from "@calibra-facil/jobs-core/certificate/layout-data";
import {
  compileMethodDraft,
  engineCoverageFactorOf,
  hasErrors,
  runOfficialExecution,
  type CompiledMethod,
} from "@calibra-facil/method-definition";
import {
  listTemplates,
  type TemplateModule,
} from "@calibra-facil/method-templates";
import type { MethodTemplateLanguage } from "@calibra-facil/schemas";
import { describe, expect, it } from "vitest";

import { testMethodEngine as engine } from "../../../test/method-engine";
import { buildAssetPlan } from "./asset-plan";
import {
  buildExecutionData,
  executionAttempts,
  slotEnvironment,
} from "./job-data";
import { buildJobPlan, DEMO_PLAN } from "./job-plan";
import { createRng, DEMO_RNG_SEED } from "./prng";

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

function templateOf(
  key: string,
  language: MethodTemplateLanguage,
): TemplateModule {
  const template = listTemplates(language).find((item) => item.key === key);
  if (!template) throw new Error(`no template ${key}`);
  return template;
}

function compiledOf(template: TemplateModule): CompiledMethod {
  const compiled = compileMethodDraft(template.buildDraft(), { engine });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  return compiled.method;
}

function certificateGapsOf(
  template: TemplateModule,
  method: CompiledMethod,
  data: Record<string, unknown>,
) {
  const { execution, results } = runOfficialExecution(method, {
    data,
    dataFields: template.productDefinition.dataFields,
    calibrationPhases: null,
    engine,
  });
  return {
    execution,
    gaps: certificateResultGaps(
      {
        methodSnapshot: {
          methodId: 1,
          methodName: template.defaultName,
          methodVersion: 1,
          dataFields: template.productDefinition.dataFields,
          formulas: template.productDefinition.formulas,
          measurementModels: template.productDefinition.measurementModels,
          curveFits: template.productDefinition.curveFits,
        },
        data,
        results,
        assetSnapshot: null,
      },
      engineCoverageFactorOf(engine),
    ),
  };
}

describe("every calibration the demo seed records can be approved with a true certificate", () => {
  for (const language of METHOD_LANGUAGES) {
    for (const [key, specs] of SEEDED) {
      it(`${key} ${JSON.stringify(specs)} with methods in ${language}`, () => {
        const template = templateOf(key, language);
        const method = compiledOf(template);
        for (let seed = 1; seed <= 12; seed += 1) {
          const { data } = buildExecutionData(key, specs, createRng(seed));
          const { execution, gaps } = certificateGapsOf(template, method, data);
          expect(execution.ok).toBe(true);
          expect(gaps).toEqual([]);
        }
      }, 60_000);
    }
  }
});

const SUBMITTED = new Set(["APPROVED", "REJECTED", "REVIEW"]);

const PLAN_DAYS = [
  "2026-03-02T12:00:00Z",
  "2026-06-15T12:00:00Z",
  "2026-09-30T12:00:00Z",
  "2026-12-22T12:00:00Z",
];

describe("the demo seed's own plan: every calibration it submits, on the data it generates for that slot, gets a certificate the checks accept", () => {
  const methods = new Map(
    SEEDED.map(([key]) => {
      const template = templateOf(key, "pt-BR");
      return [key, { template, method: compiledOf(template) }] as const;
    }),
  );

  for (const day of PLAN_DAYS) {
    it(`planned on ${day.slice(0, 10)}`, () => {
      const root = createRng(DEMO_RNG_SEED);
      const assets = buildAssetPlan(root.fork("assets"));
      const plan = buildJobPlan(
        new Date(day),
        assets,
        DEMO_PLAN,
        root.fork("job-plan"),
      );
      const assetByTag = new Map(assets.map((asset) => [asset.tag, asset]));
      const dataRng = root.fork("job-data");
      const refused: string[] = [];
      let submitted = 0;
      let refitted = 0;
      for (const planned of plan) {
        if (planned.final === "DRAFT") continue;
        const asset = assetByTag.get(planned.assetTag);
        const entry = methods.get(planned.templateKey);
        if (!asset || !entry) throw new Error(`slot ${planned.slot}`);
        const slotRng = dataRng.fork(`slot-${planned.slot}`);
        slotEnvironment(slotRng);
        let recorded: ReturnType<typeof certificateGapsOf> | null = null;
        for (const data of executionAttempts(
          planned,
          asset.specifications,
          slotRng,
        )) {
          const attempt = certificateGapsOf(entry.template, entry.method, data);
          if (!hasErrors(attempt.execution.diagnostics)) {
            recorded = attempt;
            break;
          }
        }
        if (recorded === null) {
          refused.push(`slot ${planned.slot}: no worksheet calculated`);
          continue;
        }
        if (!SUBMITTED.has(planned.final)) continue;
        submitted += 1;
        if (
          recorded.execution.diagnostics.some(
            (item) => item.code === "CURVE_FIT_SCATTER_ADDED",
          )
        ) {
          refitted += 1;
        }
        if (recorded.gaps.length > 0) {
          refused.push(
            `slot ${planned.slot} (${planned.templateKey}, ${planned.assetTag}): ${JSON.stringify(recorded.gaps)}`,
          );
        }
      }
      expect(refused).toEqual([]);
      expect(submitted).toBeGreaterThan(60);
      expect(refitted).toBeGreaterThan(0);
    }, 240_000);
  }
});
