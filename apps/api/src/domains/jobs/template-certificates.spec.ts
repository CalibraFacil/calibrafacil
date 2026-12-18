import { describe, expect, it } from "vitest";
import type { CertificateJobData } from "@calibra-facil/certificate-data";
import { certificateMessages } from "@calibra-facil/documents";
import { buildCertificateLayoutData } from "@calibra-facil/jobs-core/certificate/layout-data";
import {
  compileMethodDraft,
  runOfficialExecution,
  type CompiledMethod,
  type CompiledMethodExecutionResult,
} from "@calibra-facil/method-definition";
import {
  listTemplates,
  type TemplateModule,
} from "@calibra-facil/method-templates";
import type { MethodTemplateLanguage } from "@calibra-facil/schemas";
import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";
import {
  formatCoverageFactor,
  formatCoveragePercent,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
} from "@calibra-facil/shared/decimal";
import { testMethodEngine as engine } from "../../../test/method-engine";

type Figures = {
  expandedUncertainty: string;
  coverageFactor: string;
  effectiveDegreesOfFreedom: string | null;
};

function compiledOf(template: TemplateModule): CompiledMethod {
  const result = compileMethodDraft(template.buildDraft(), {
    engine,
    previewScenarios: [...template.previewScenarios],
    includePreviewScenariosInFingerprint: false,
  });
  if (!result.ok) {
    throw new Error(result.diagnostics.map((item) => item.code).join(", "));
  }
  return result.method;
}

function rowsOf(value: unknown): string[] {
  return (Array.isArray(value) ? value : [value]).map(String);
}

function engineFigures(
  method: CompiledMethod,
  execution: CompiledMethodExecutionResult,
): Figures[] {
  const model = method.measurementModels.find(
    (item) =>
      item.reporting?.role === "primary_result" ||
      item.reporting?.role === "measured_value",
  );
  if (model) {
    const recorded = execution.measurementModelResults.find(
      (item) => item.key === model.key,
    );
    const results = recorded
      ? Array.isArray(recorded.result)
        ? recorded.result
        : [recorded.result]
      : [];
    return results.map((result) => ({
      expandedUncertainty: result.expandedUncertainty,
      coverageFactor: result.coverageFactor,
      effectiveDegreesOfFreedom: result.effectiveDegreesOfFreedom,
    }));
  }
  const keyOf = (role: string) =>
    method.formulas.find((formula) => formula.reporting?.role === role)?.key;
  const valuesOf = (role: string) => {
    const key = keyOf(role);
    return key === undefined ? [] : rowsOf(execution.outputs[key]);
  };
  const uncertainty = valuesOf("expanded_uncertainty");
  const factors = valuesOf("coverage_factor");
  const degrees = valuesOf("effective_degrees_of_freedom");
  const declaredFactor =
    method.coverage?.kind === "factor" ? method.coverage.factor : null;
  return uncertainty.map((value, row) => ({
    expandedUncertainty: value,
    coverageFactor: factors[row] ?? declaredFactor ?? "",
    effectiveDegreesOfFreedom: degrees[row] ?? null,
  }));
}

function statedProbability(method: CompiledMethod): string | null {
  const model = method.measurementModels.find(
    (item) => item.reporting?.role && item.reporting.role !== "auxiliary",
  );
  if (model) {
    return model.coverage.kind === "probability"
      ? model.coverage.probability
      : null;
  }
  return method.coverage?.kind === "probability"
    ? method.coverage.probability
    : null;
}

function certificateJob(
  template: TemplateModule,
  data: Record<string, unknown>,
  results: Record<string, unknown>,
  formulas = template.productDefinition.formulas,
): CertificateJobData {
  return {
    jobId: "CAL-2026-0001",
    verificationToken: "token",
    organizationId: "org",
    unitId: 1,
    performedAt: new Date("2026-12-10T12:00:00Z"),
    approvedAt: new Date("2026-12-11T12:00:00Z"),
    approverName: "Ana Aprovadora",
    lab: {
      name: "Laboratório",
      city: "Canoas",
      state: "RS",
      accreditationNumber: null,
      accreditationActive: false,
      technicalManagerTitle: null,
    },
    customer: { name: "Cliente", address: null },
    asset: {
      name: template.defaultName,
      serialNumber: "SN",
      tag: "TAG",
      model: null,
      manufacturer: null,
    },
    methodSnapshot: {
      methodId: 1,
      methodName: template.defaultName,
      methodVersion: 1,
      dataFields: template.productDefinition.dataFields,
      formulas,
      measurementModels: template.productDefinition.measurementModels,
    },
    data,
    results,
  };
}

function executeWorkedExample(template: TemplateModule) {
  const worked = template.governance?.workedExample;
  const scenario = template.previewScenarios.find(
    (item) => item.key === worked?.scenarioKey,
  );
  if (!scenario) throw new Error(`${template.key}: no worked example`);
  const method = compiledOf(template);
  const { execution, results } = runOfficialExecution(method, {
    data: scenario.inputs,
    dataFields: template.productDefinition.dataFields,
    calibrationPhases: scenario.calibrationPhases ?? null,
    engine,
  });
  return { method, execution, results, data: scenario.inputs };
}

const templates = listTemplates().filter(
  (template) => template.governance?.workedExample,
);

describe("the certificate of each template's worked example states what the engine computed", () => {
  for (const template of templates) {
    it(template.key, () => {
      const { method, execution, results, data } =
        executeWorkedExample(template);
      expect(execution.ok).toBe(true);
      const layout = buildCertificateLayoutData(
        certificateJob(template, data, results),
      );
      if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
      const rows = layout.data.resultTables.flatMap((table) => table.rows);
      const figures = engineFigures(method, execution);
      expect(rows.length).toBe(figures.length);
      expect(rows.length).toBeGreaterThan(0);
      rows.forEach((row, index) => {
        const engineRow = figures[index];
        expect(engineRow).toBeDefined();
        if (!engineRow) return;
        expect(row.expandedUncertainty).toBe(
          formatExpandedUncertainty(engineRow.expandedUncertainty),
        );
        expect(row.coverageFactor).toBe(
          formatCoverageFactor(engineRow.coverageFactor),
        );
        expect(row.effectiveDegreesOfFreedom ?? null).toBe(
          engineRow.effectiveDegreesOfFreedom === null
            ? null
            : formatEffectiveDegreesOfFreedom(
                engineRow.effectiveDegreesOfFreedom,
              ),
        );
      });
      const probability = statedProbability(method);
      const statement = layout.data.uncertaintyStatement;
      if (probability === null) {
        expect(statement).not.toContain("%");
      } else {
        expect(statement).toContain(`${formatCoveragePercent(probability)} %`);
      }
      const [first] = figures;
      if (
        probability !== null &&
        first &&
        first.effectiveDegreesOfFreedom !== null
      ) {
        const dof = formatEffectiveDegreesOfFreedom(
          first.effectiveDegreesOfFreedom,
        );
        if (dof === "∞") expect(statement).toContain("ν(eff) = ∞");
        else if (dof && !dof.startsWith(">")) {
          expect(statement).toContain(`ν(eff) = ${dof} `);
        }
      }
    });
  }
});

describe("the tachometer: ν_eff is the one its k was computed with", () => {
  const template = templates.find(
    (item) => item.key === "frequency-indication",
  );

  it("prints ν(eff) = 8 where a guess printed 0", () => {
    expect(template).toBeDefined();
    if (!template) return;
    const { results, data } = executeWorkedExample(template);
    const layout = buildCertificateLayoutData(
      certificateJob(template, data, results),
    );
    if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
    const [row] = layout.data.resultTables.flatMap((table) => table.rows);
    expect(row?.effectiveDegreesOfFreedom).toBe("8");
    expect(row?.coverageFactor).toBe("2,37");
    expect(layout.data.uncertaintyStatement).toContain("ν(eff) = 8 ");
  });

  it("refuses with a stable gap when the method declares no ν_eff", () => {
    expect(template).toBeDefined();
    if (!template) return;
    const { results, data } = executeWorkedExample(template);
    const undeclared = template.productDefinition.formulas.map((formula) =>
      formula.reporting?.role === "effective_degrees_of_freedom"
        ? {
            ...formula,
            reporting: { ...formula.reporting, role: "auxiliary" as const },
          }
        : formula,
    );
    const layout = buildCertificateLayoutData(
      certificateJob(template, data, results, undeclared),
    );
    expect(layout.ok).toBe(false);
    if (layout.ok) return;
    expect(layout.reasons).toContainEqual({
      gap: "result_role_undeclared",
      role: "effective_degrees_of_freedom",
      tableKey: "pontos_rotacao",
    });
  });
});

const LANGUAGES = [
  "pt-BR",
  "en",
  "de",
  "pl",
  "it",
] as const satisfies ReadonlyArray<
  MethodTemplateLanguage & CertificateLanguage
>;

const PORTUGUESE =
  /(?:^|[^\p{L}])(incerteza|abrangência|medição|calibração|repetibilidade|indicação|padrão|leitura|erro|fator)(?![\p{L}])/iu;

function sameNumber(text: string | null | undefined): string | null {
  return text === null || text === undefined ? null : text.replace(",", ".");
}

describe("each template's worked example in each language", () => {
  for (const template of templates) {
    const reference = executeWorkedExample(template);
    const referenceLayout = buildCertificateLayoutData(
      certificateJob(template, reference.data, reference.results),
    );

    for (const language of LANGUAGES) {
      it(`${template.key} in ${language}`, () => {
        const localized = template.inLanguage(language);
        const { method, execution, results, data } =
          executeWorkedExample(localized);
        expect(execution.ok).toBe(true);
        expect(execution.outputs).toEqual(reference.execution.outputs);
        expect(execution.measurementModelResults).toEqual(
          reference.execution.measurementModelResults,
        );
        expect(engineFigures(method, execution)).toEqual(
          engineFigures(reference.method, reference.execution),
        );

        const layout = buildCertificateLayoutData(
          certificateJob(localized, data, results),
          { language },
        );
        if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
        if (!referenceLayout.ok) throw new Error("pt-BR layout refused");
        const rows = layout.data.resultTables.flatMap((table) => table.rows);
        const referenceRows = referenceLayout.data.resultTables.flatMap(
          (table) => table.rows,
        );
        expect(rows.length).toBe(referenceRows.length);
        rows.forEach((row, index) => {
          const pt = referenceRows[index];
          expect(sameNumber(row.expandedUncertainty)).toBe(
            sameNumber(pt?.expandedUncertainty),
          );
          expect(sameNumber(row.coverageFactor)).toBe(
            sameNumber(pt?.coverageFactor),
          );
          expect(sameNumber(row.effectiveDegreesOfFreedom)).toBe(
            sameNumber(pt?.effectiveDegreesOfFreedom),
          );
        });

        const statement = layout.data.uncertaintyStatement ?? "";
        const opening =
          certificateMessages(language).coverageFactorStated.split("{k}")[0];
        expect(opening).toBeDefined();
        expect(statement.startsWith(opening ?? "")).toBe(true);
        if (language !== "pt-BR") {
          const texts = [
            statement,
            ...layout.data.resultTables.map((table) => table.title),
          ];
          expect(texts.filter((text) => PORTUGUESE.test(text))).toEqual([]);
        }
      });
    }
  }
});
