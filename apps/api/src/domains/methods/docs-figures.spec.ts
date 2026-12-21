import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  runMethodPreview,
  type MethodDraft,
} from "@calibra-facil/method-definition";
import {
  formatCoverageFactor,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
} from "@calibra-facil/shared/decimal";
import { withFormatLocale } from "@calibra-facil/shared/format";

import { TEMPLATE_REGISTRY } from "@calibra-facil/method-templates";

import { testMethodEngine as engine } from "../../../test/method-engine";

const DOCS = new URL("../../../../docs/content/docs/", import.meta.url);

function page(path: string): string {
  return readFileSync(new URL(path, DOCS), "utf8");
}

function digitsOf(text: string): string {
  return text.replace(/[.,]/g, "");
}

function startsLike(engineValue: string, written: string): boolean {
  return digitsOf(engineValue).startsWith(digitsOf(written));
}

const WORKED_MODEL: MethodDraft = {
  id: "docs_worked_example",
  version: 1,
  status: "draft",
  name: "Exemplo resolvido",
  inputs: [
    {
      kind: "repeated_observation",
      key: "leituras",
      label: "Leituras",
      minCount: 5,
      required: true,
      typeA: { enabled: true },
    },
  ],
  formulas: [],
  measurementModels: [
    {
      key: "erro",
      label: "Erro",
      measurand: "E",
      expression: "I - (m_A + m_B) + dI",
      coverageProbability: "0.9545",
      degreesOfFreedomRule: "truncated",
      dominantContributionCoverage: "distribution_factor",
      quantities: [
        {
          symbol: "I",
          uncertainty: {
            kind: "typeA",
            observations: { kind: "series", inputKey: "leituras" },
          },
        },
        {
          symbol: "m_A",
          source: { kind: "constant", value: "100.00005" },
          uncertainty: {
            kind: "normal",
            expandedUncertainty: "0.00016",
            coverageFactor: "2",
          },
        },
        {
          symbol: "m_B",
          source: { kind: "constant", value: "99.99998" },
          uncertainty: {
            kind: "normal",
            expandedUncertainty: "0.00016",
            coverageFactor: "2",
          },
        },
        {
          symbol: "dI",
          source: { kind: "constant", value: "0" },
          uncertainty: { kind: "rectangular", halfWidth: "0.00005" },
        },
      ],
      relationships: [
        { kind: "correlation", between: ["m_A", "m_B"], value: "1" },
      ],
    },
  ],
  acceptanceCriteria: [],
  previewScenarios: [],
  metadata: {},
};

function workedResult() {
  const compiled = compileMethodDraft(WORKED_MODEL, { engine });
  if (!compiled.ok) {
    throw new Error(compiled.diagnostics.map((item) => item.code).join(", "));
  }
  const preview = runMethodPreview(
    compiled.method,
    {
      key: "docs",
      label: "Docs",
      inputs: {
        leituras: ["200.0012", "200.0014", "200.0011", "200.0013", "200.0015"],
      },
    },
    { engine },
  );
  const [model] = preview.measurementModelResults;
  const result = model && !Array.isArray(model.result) ? model.result : null;
  if (!result) throw new Error("the worked example produced no result");
  return result;
}

function engineTable(text: string): Record<string, string> {
  const rows: Record<string, string> = {};
  for (const [label, name] of [
    ["$E$", "value"],
    ["$u_c^2$", "combinedVariance"],
    ["$u_c$", "combinedStandardUncertainty"],
    ["$\\nu_{\\text{eff}}$", "effectiveDegreesOfFreedom"],
    ["$k$", "coverageFactor"],
    ["$U$", "expandedUncertainty"],
  ] as const) {
    const line = text
      .split("\n")
      .find(
        (row) =>
          row.startsWith(`| ${label} `) &&
          /\|\s*[0-9][0-9.E-]+\s*\|$/.test(row),
      );
    const value = line?.split("|")[2]?.trim();
    if (value) rows[name] = value;
  }
  return rows;
}

describe("the figures the documentation states are the engine's", () => {
  for (const file of [
    "incerteza/motor-matematico.mdx",
    "incerteza/motor-matematico.en.mdx",
  ]) {
    it(`${file}: the worked example's table is what the engine returns`, () => {
      const result = workedResult();
      const table = engineTable(page(file));
      expect(Object.keys(table)).toHaveLength(6);
      const engineFigures: Record<string, string> = {
        value: result.value,
        combinedVariance: result.combinedVariance,
        combinedStandardUncertainty: result.combinedStandardUncertainty,
        effectiveDegreesOfFreedom: result.effectiveDegreesOfFreedom,
        coverageFactor: result.coverageFactor,
        expandedUncertainty: result.expandedUncertainty,
      };
      for (const [name, written] of Object.entries(table)) {
        expect(engineFigures[name], name).toBe(written);
      }
    });
  }

  it("motor-matematico: the figures written for the certificate are the rounded engine figures", () => {
    const result = workedResult();
    const text = page("incerteza/motor-matematico.mdx");
    withFormatLocale("pt-BR", () => {
      expect(text).toContain(
        `$U$ = ${formatExpandedUncertainty(result.expandedUncertainty)} g`,
      );
      expect(text).toContain(
        `$k$ = ${formatCoverageFactor(result.coverageFactor)}`,
      );
      expect(text).toContain(
        `$\\nu_{\\text{eff}}$ = ${formatEffectiveDegreesOfFreedom(result.effectiveDegreesOfFreedom)}`,
      );
    });
  });

  const tachometer = (() => {
    const template = TEMPLATE_REGISTRY["frequency-indication"];
    const compiled = compileMethodDraft(template.buildDraft(), { engine });
    if (!compiled.ok) throw new Error("the tachometer does not compile");
    const [scenario] = template.previewScenarios;
    if (!scenario) throw new Error("the tachometer has no scenario");
    const preview = runMethodPreview(compiled.method, scenario, { engine });
    const entry = preview.measurementModelResults.find(
      (item) => item.key === "erro_rotacao",
    );
    const row = Array.isArray(entry?.result) ? entry.result[0] : entry?.result;
    if (!row) throw new Error("the tachometer's model has no result");
    return {
      k: row.coverageFactor,
      U: row.expandedUncertainty,
      veff: row.coverageDegreesOfFreedom ?? row.effectiveDegreesOfFreedom,
    };
  })();

  for (const [file, kWritten, uWritten] of [
    ["metodos/formulas.mdx", "2,366419…", "1,932173…"],
    ["metodos/formulas.en.mdx", "2.366419…", "1.932173…"],
  ] as const) {
    it(`${file}: the tachometer's corrected k and U`, () => {
      const text = page(file);
      expect(text).toContain(kWritten);
      expect(text).toContain(uWritten);
      expect(startsLike(tachometer.k, kWritten.replace("…", ""))).toBe(true);
      expect(startsLike(tachometer.U, uWritten.replace("…", ""))).toBe(true);
    });
  }

  for (const [file, locale] of [
    ["certificados/layout-e-numeracao.mdx", "pt-BR"],
    ["certificados/layout-e-numeracao.en.mdx", "en"],
  ] as const) {
    it(`${file}: the tachometer's certificate figures`, () => {
      const text = page(file);
      withFormatLocale(locale, () => {
        expect(text).toContain(`k = ${formatCoverageFactor(tachometer.k)}`);
        expect(text).toContain(
          `ν(eff) = ${formatEffectiveDegreesOfFreedom(tachometer.veff)}`,
        );
      });
    });
  }
});
