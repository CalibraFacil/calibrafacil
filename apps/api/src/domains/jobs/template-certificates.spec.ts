import { describe, expect, it } from "vitest";
import type { CertificateJobData } from "@calibra-facil/certificate-data";
import { certificateMessages } from "@calibra-facil/documents";
import {
  buildCheckedCertificateLayoutData,
  type BuildLayoutDataOptions,
} from "@calibra-facil/jobs-core/certificate/layout-data";
import {
  compileMethodDraft,
  engineCoverageFactorOf,
  runOfficialExecution,
  type MethodDraft,
  type CompiledMethod,
  type CompiledMethodExecutionResult,
} from "@calibra-facil/method-definition";
import {
  listTemplates,
  localizeTemplateSource,
  massBalance,
  type TemplateModule,
} from "@calibra-facil/method-templates";
import {
  MethodFormulaSchema,
  MethodMeasurementModelSchema,
  MethodInputFieldSchema,
  type MethodTemplateLanguage,
} from "@calibra-facil/schemas";
import {
  CERTIFICATE_LANGUAGES,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";
import {
  formatCoverageFactor,
  approximateCoveragePercent,
  formatExpandedUncertainty,
  reportedCoverageFactorText,
} from "@calibra-facil/shared/decimal";
import { testMethodEngine as engine } from "../../../test/method-engine";

const coverageStatementOf = engineCoverageFactorOf(engine);

function coverageFactorOf(
  probability: string,
  degreesOfFreedom: string,
): string | null {
  const statement = coverageStatementOf(
    probability,
    degreesOfFreedom,
    "fractional",
  );
  return statement !== null && typeof statement === "object"
    ? statement.coverageFactor
    : null;
}

function buildCertificateLayoutData(
  job: CertificateJobData,
  options: BuildLayoutDataOptions = {},
) {
  return buildCheckedCertificateLayoutData(job, coverageStatementOf, options);
}

function canonicalDegrees(printed: string): string {
  return printed.replace(",", ".");
}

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
  if (model) return model.coverage.probability;
  return method.coverage?.probability ?? null;
}

function certificateJob(
  template: TemplateModule,
  data: Record<string, unknown>,
  results: Record<string, unknown>,
  formulas = template.productDefinition.formulas,
  measurementModels = template.productDefinition.measurementModels,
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
      measurementModels,
      curveFits: template.productDefinition.curveFits,
    },
    standardsSnapshot: [],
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
        if (engineRow.effectiveDegreesOfFreedom === null) {
          expect(row.effectiveDegreesOfFreedom ?? null).toBeNull();
        }
        const printedDegrees = row.effectiveDegreesOfFreedom;
        const probability = statedProbability(method);
        if (
          probability !== null &&
          printedDegrees &&
          !printedDegrees.startsWith(">")
        ) {
          const atPrinted = coverageFactorOf(
            probability,
            printedDegrees === "∞"
              ? "Infinity"
              : canonicalDegrees(printedDegrees),
          );
          expect(formatCoverageFactor(atPrinted)).toBe(row.coverageFactor);
        }
      });
      const probability = statedProbability(method);
      const statement = layout.data.uncertaintyStatement;
      expect(probability).not.toBeNull();
      expect(statement).toContain(
        `aproximadamente ${approximateCoveragePercent(probability)} %`,
      );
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

  it("refuses with a stable gap when a worksheet declares no ν_eff", () => {
    const frequency = byKey("frequency-indication");
    const inputs = frequency.previewScenarios[0]?.inputs ?? {};
    const draft = frequency.buildDraft();
    asWorksheet(draft);
    const compiled = compileMethodDraft(draft, {
      engine,
      previewScenarios: [],
      includePreviewScenariosInFingerprint: false,
    });
    if (!compiled.ok) throw new Error("the worksheet does not compile");
    const { results } = runOfficialExecution(compiled.method, {
      data: inputs,
      dataFields: frequency.productDefinition.dataFields,
      calibrationPhases: null,
      engine,
    });
    const undeclared = snapshotFormulasOf(draft).map((formula) =>
      formula.reporting?.role === "effective_degrees_of_freedom"
        ? {
            ...formula,
            reporting: { ...formula.reporting, role: "auxiliary" as const },
          }
        : formula,
    );
    const layout = buildCertificateLayoutData(
      certificateJob(frequency, inputs, results, undeclared, []),
    );
    expect(layout.ok).toBe(false);
    if (layout.ok) return;
    expect(layout.reasons).toContainEqual({
      gap: "result_role_undeclared",
      role: "effective_degrees_of_freedom",
      tableKey: "pontos_rotacao",
      tableLabel: "Pontos de calibração de rotação",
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

function withoutBudgetLabels(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutBudgetLabels);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]) =>
      key === "metadata" ? [] : [[key, withoutBudgetLabels(entry)]],
    ),
  );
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
        expect(withoutBudgetLabels(execution.measurementModelResults)).toEqual(
          withoutBudgetLabels(reference.execution.measurementModelResults),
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
        const messages = certificateMessages(language);
        const openings = [
          messages.coverageStudentDof,
          messages.coverageInfiniteDof,
          messages.coverageStudentDofAbove,
          messages.coverageFactorStated,
        ].map((sentence) => sentence.split("{k}")[0] ?? "");
        expect(openings.some((opening) => statement.startsWith(opening))).toBe(
          true,
        );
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

function byKey(key: string): TemplateModule {
  const found = listTemplates().find((template) => template.key === key);
  if (!found) throw new Error(`no template ${key}`);
  return found;
}

function snapshotFormulasOf(draft: MethodDraft) {
  return draft.formulas.map((formula) => ({
    outputKey: formula.key,
    label: formula.label,
    expression: formula.expression,
    ...(formula.scope ? { scope: formula.scope } : {}),
    ...(formula.outputUnit ? { unit: formula.outputUnit } : {}),
    ...(formula.reporting ? { reporting: formula.reporting } : {}),
  }));
}

type Attempt =
  | { compiled: false; codes: string[] }
  | {
      compiled: true;
      layout: ReturnType<typeof buildCertificateLayoutData>;
      warnings: string[];
    };

function attempt(
  template: TemplateModule,
  inputs: Record<string, unknown>,
  mutate: (draft: MethodDraft) => void = () => {},
  options: BuildLayoutDataOptions = {},
): Attempt {
  const draft = template.buildDraft();
  mutate(draft);
  const compiled = compileMethodDraft(draft, {
    engine,
    previewScenarios: [],
    includePreviewScenariosInFingerprint: false,
  });
  if (!compiled.ok) {
    return {
      compiled: false,
      codes: compiled.diagnostics
        .filter((item) => item.severity === "error")
        .map((item) => item.code),
    };
  }
  const { execution, results } = runOfficialExecution(compiled.method, {
    data: inputs,
    dataFields: template.productDefinition.dataFields,
    calibrationPhases: null,
    engine,
  });
  expect(execution.ok).toBe(true);
  const job = certificateJob(
    template,
    inputs,
    results,
    draft.formulas.length > 0
      ? snapshotFormulasOf(draft)
      : template.productDefinition.formulas,
    draft.measurementModels.length > 0
      ? template.productDefinition.measurementModels
      : [],
  );
  return {
    compiled: true,
    layout: buildCertificateLayoutData(job, options),
    warnings: compiled.diagnostics
      .filter((item) => item.severity === "warning")
      .map((item) => item.code),
  };
}

function printed(result: Attempt) {
  if (!result.compiled) throw new Error(`compile refused: ${result.codes}`);
  if (!result.layout.ok) {
    throw new Error(JSON.stringify(result.layout.reasons));
  }
  return result.layout.data;
}

function gapsOf(result: Attempt) {
  if (!result.compiled) throw new Error(`compile refused: ${result.codes}`);
  if (result.layout.ok) throw new Error("the certificate was not refused");
  return result.layout.reasons;
}

const WORKSHEET_SQUARES =
  "(leitura_1 - media) ^ 2 + (leitura_2 - media) ^ 2 + (leitura_3 - media) ^ 2";

function worksheetFormula(
  key: string,
  expression: string,
  role: NonNullable<MethodDraft["formulas"][number]["reporting"]>["role"],
  unit?: string,
): MethodDraft["formulas"][number] {
  return {
    key,
    label: key,
    expression,
    scope: { kind: "table_row", tableKey: "pontos_rotacao" },
    required: true,
    ...(unit ? { outputUnit: unit } : {}),
    reporting: {
      role,
      ...(role === "primary_result" ||
      role === "coverage_factor" ||
      role === "expanded_uncertainty"
        ? { includeInCertificate: true }
        : {}),
    },
  };
}

function asWorksheet(draft: MethodDraft): void {
  draft.measurementModels = [];
  draft.coverage = {
    kind: "probability",
    probability: "0.9545",
    degreesOfFreedomRule: "truncated",
  };
  draft.formulas = [
    worksheetFormula(
      "media",
      "(leitura_1 + leitura_2 + leitura_3) / 3",
      "auxiliary",
      "rpm",
    ),
    worksheetFormula(
      "erro",
      "media - valor_referencia",
      "primary_result",
      "rpm",
    ),
    worksheetFormula(
      "u_repetibilidade",
      `sqrt((${WORKSHEET_SQUARES}) / 2) / sqrt(3)`,
      "uncertainty_component",
      "rpm",
    ),
    worksheetFormula(
      "var_repetibilidade",
      `(${WORKSHEET_SQUARES}) / 6`,
      "auxiliary",
    ),
    worksheetFormula(
      "var_combinada",
      "var_repetibilidade + (resolucao ^ 2) / 12 + (incerteza_referencia / k_referencia) ^ 2 + (deriva_padrao ^ 2) / 3 + u_resolucao_referencia ^ 2",
      "auxiliary",
    ),
    worksheetFormula(
      "u_combinada",
      "sqrt(var_combinada)",
      "combined_standard_uncertainty",
      "rpm",
    ),
    worksheetFormula(
      "veff",
      "if_zero(var_repetibilidade, 1000000000, (var_combinada ^ 2) / ((var_repetibilidade ^ 2) / 2))",
      "effective_degrees_of_freedom",
    ),
    worksheetFormula(
      "fator_k",
      "if_zero(var_repetibilidade, normal_coverage_factor, student_t_inverse_2t(1 - coverage_probability, veff))",
      "coverage_factor",
    ),
    worksheetFormula(
      "u_expandida",
      "fator_k * u_combinada",
      "expanded_uncertainty",
      "rpm",
    ),
  ];
}

function atProbability(probability: string) {
  return (draft: MethodDraft) => {
    for (const model of draft.measurementModels) {
      if (model.coverageProbability !== undefined) {
        model.coverageProbability = probability;
      }
    }
  };
}

function formulaOf(draft: MethodDraft, key: string) {
  const found = draft.formulas.find((formula) => formula.key === key);
  if (!found) throw new Error(`no formula ${key}`);
  return found;
}

function volumeAtTwoDegreesOfFreedom(
  options: BuildLayoutDataOptions = {},
  rule: "truncated" | "fractional" = "fractional",
): Attempt {
  return attempt(
    byKey("volume-glassware"),
    {
      ponto: [{ volume_nominal: 100 }],
      determinacoes: [
        { I_L: 149.82, I_E: 50, t_w: 20 },
        { I_L: 149.82, I_E: 50, t_w: 20 },
      ],
      t_a: 20,
      amplitude_t_w: 0,
      pureza_agua: 0,
      u_evaporacao: 0,
      rho_a: 0.0012,
      rho_b: 8,
      gamma: 0.00001,
      u_balanca: 0.0009,
      u_termometro: 0.0045,
      u_rho_a: 0.00000176,
      u_rho_b: 0.0346,
      gamma_semiamplitude: 0.0000005,
      menisco_semiamplitude: 0.015,
    },
    (draft) => {
      const [model] = draft.measurementModels;
      if (model?.coverageProbability !== undefined) {
        model.degreesOfFreedomRule = rule;
      }
      for (const quantity of model?.quantities ?? []) {
        if (quantity.symbol !== "dv_rep") continue;
        quantity.uncertainty = {
          kind: "standard",
          standardUncertainty: "0.05",
        };
        quantity.degreesOfFreedom = 2;
      }
    },
    options,
  );
}

describe("the reviewer's adversarial cases: what the certificate states is true", () => {
  it("A: the tachometer with zero repeatability states the normal factor of 95.45 %", () => {
    const data = printed(
      attempt(byKey("frequency-indication"), {
        pontos_rotacao: [
          {
            valor_referencia: 1500,
            incerteza_referencia: 1,
            k_referencia: 2,
            resolucao: 1,
            deriva_padrao: 0,
            u_resolucao_referencia: 0,
            leitura_1: 1501,
            leitura_2: 1501,
            leitura_3: 1501,
          },
        ],
      }),
    );
    const [row] = data.resultTables.flatMap((table) => table.rows);
    expect(row?.coverageFactor).toBe("2,00");
    expect(row?.effectiveDegreesOfFreedom).toBe("∞");
    expect(data.uncertaintyStatement).toContain("aproximadamente 95 %");
  });

  it("B: the force template at 95 % with zero repeatability prints k = 1,96, the normal factor of 95 %", () => {
    const data = printed(
      attempt(
        byKey("force-indication"),
        {
          pontos_forca: [
            {
              valor_referencia: 1000,
              incerteza_referencia: 0.5,
              k_referencia: 2,
              resolucao_zero: 0.1,
              resolucao: 0.1,
              u_aproximacao: 0,
              leitura_1: 1000.2,
              leitura_2: 1000.2,
              leitura_3: 1000.2,
            },
          ],
          deriva_padrao: 0,
          coef_temperatura_padrao: 0,
          diferenca_temperatura: 0,
        },
        atProbability("0.95"),
      ),
    );
    const [row] = data.resultTables.flatMap((table) => table.rows);
    expect(row?.coverageFactor).toBe("1,96");
    expect(row?.effectiveDegreesOfFreedom).toBe("∞");
    expect(data.uncertaintyStatement).toContain("k = 1,96");
    expect(data.uncertaintyStatement).toContain("95 %");
  });

  it("C: a model under the truncated rule at ν = 2.1247 takes k at 2 and prints 2", () => {
    const data = printed(volumeAtTwoDegreesOfFreedom({}, "truncated"));
    const [row] = data.resultTables.flatMap((table) => table.rows);
    expect(row?.coverageFactor).toBe("4,53");
    expect(row?.effectiveDegreesOfFreedom).toBe("2");
    expect(data.uncertaintyStatement).toContain("k = 4,53");
    expect(data.uncertaintyStatement).toContain("ν(eff) = 2 graus");
  });

  it("C: a model under the fractional rule at ν = 2.1247 prints the ν whose t factor is the printed k, not 2", () => {
    const data = printed(volumeAtTwoDegreesOfFreedom());
    const [row] = data.resultTables.flatMap((table) => table.rows);
    expect(row?.coverageFactor).toBe("4,27");
    expect(row?.effectiveDegreesOfFreedom).toBe("2,124");
    expect(row?.point).toBe("100,00 mL");
    expect(data.uncertaintyStatement).toContain("ν(eff) = 2,124 graus");
    expect(
      reportedCoverageFactorText(coverageFactorOf("0.9545", "2.124")),
    ).toBe("4.27");
    expect(reportedCoverageFactorText(coverageFactorOf("0.9545", "2"))).toBe(
      "4.53",
    );
  });

  it("D: negative errors, many digits and three points", () => {
    const data = printed(
      attempt(byKey("force-indication"), {
        pontos_forca: [
          {
            valor_referencia: "1000",
            incerteza_referencia: "0.5",
            k_referencia: "2",
            resolucao_zero: "0.1",
            resolucao: "0.1",
            u_aproximacao: "0",
            leitura_1: "999.85",
            leitura_2: "999.75",
            leitura_3: "999.95",
          },
          {
            valor_referencia: "123456789012",
            incerteza_referencia: "50",
            k_referencia: "2",
            resolucao_zero: "1",
            resolucao: "1",
            u_aproximacao: "0",
            leitura_1: "123456789000",
            leitura_2: "123456789010",
            leitura_3: "123456789030",
          },
        ],
        deriva_padrao: "0",
        coef_temperatura_padrao: "0",
        diferenca_temperatura: "0",
      }),
    );
    const rows = data.resultTables.flatMap((table) => table.rows);
    expect(rows.map((row) => row.error)).toEqual(["-0,15", "1"]);
    expect(rows.map((row) => row.effectiveDegreesOfFreedom)).toEqual([
      ">100",
      ">100",
    ]);
  });

  it("F: the humidity points are labelled by the nominal relative humidity, the error is in %rh, and the reference humidity is printed", () => {
    const template = byKey("humidity-magnus");
    const [scenario] = template.previewScenarios;
    const inputs = scenario?.inputs ?? {};
    const rows = Array.isArray(inputs.pontos_umidade)
      ? inputs.pontos_umidade
      : [];
    const [row] = rows;
    const data = printed(
      attempt(template, {
        ...inputs,
        pontos_umidade: [
          row,
          { ...row, ur_nominal: 50, leitura_ur: 50.5, ponto_orvalho: 9.3 },
        ],
      }),
    );
    const table = data.resultTables[0];
    const tableRows = data.resultTables.flatMap((item) => item.rows);
    expect(tableRows.map((item) => item.point)).toEqual([
      "80,0 %rh",
      "50,0 %rh",
    ]);
    expect(table?.unit).toBe("%rh");
    expect(tableRows[0]?.error).toBe("0,6");
    expect(tableRows[0]?.expandedUncertainty).toBe("1,7");
  });

  it("G: the weighing certificate labels a point by its nominal load", () => {
    const data = printed(
      attempt(byKey("weighing-instrument"), {
        pontos_pesagem: [
          {
            carga_nominal: 200,
            m_ref: 200,
            indicacao: "200.00025",
            incerteza_padrao: 0.00005,
            k_referencia: 2,
            resolucao: 0.0001,
            u_empuxo: 0,
            deriva: 0,
          },
        ],
        repetibilidade: [
          {
            carga: "200 g",
            leitura_1: 200.0003,
            leitura_2: 200.0003,
            leitura_3: 200.0003,
            leitura_4: 200.0003,
            leitura_5: 200.0003,
          },
        ],
        excentricidade: [
          { posicao: "2", indicacao: 200.0003 },
          { posicao: "3", indicacao: 200.0003 },
        ],
        indicacao_centro: 200.0003,
        carga_excentricidade: 200,
      }),
    );
    const [row] = data.resultTables.flatMap((table) => table.rows);
    expect(row?.point).toBe("200,0000 g");
    expect(row?.coverageFactor).toBe("2,00");
    expect(row?.effectiveDegreesOfFreedom).toBe("∞");
  });

  it("G: the weighing certificate states the standard deviation of one indication (s = 0,00011 g, as cg-18 H1 prints it) and the eccentricity test, as EURAMET cg-18 8.3 lists and DOQ-CGCRE-097 10.4.1 requires", () => {
    const weighing = byKey("weighing-instrument");
    const inputs = weighing.previewScenarios[0]?.inputs ?? {};
    const data = printed(attempt(weighing, inputs));
    expect(data.repeatability?.rows).toEqual([
      {
        phase: "100 g",
        readings: ["100,0006", "100,0003", "100,0005", "100,0004", "100,0005"],
        value: "0,00011",
      },
    ]);
    expect(data.eccentricity).toMatchObject({
      single: true,
      unit: "g",
      rows: [
        { position: "2", reading: "100,0004", difference: "-0,0002" },
        { position: "3", reading: "100,0005", difference: "-0,0001" },
        { position: "4", reading: "100,0007", difference: "0,0001" },
        { position: "5", reading: "100,0005", difference: "-0,0001" },
      ],
      maxDeviationText: "0,0002 g",
    });
  });
});

describe("the weighing certificate states the approximation of the error of indication, as EURAMET cg-18 v4.0 8.3 allows ('by an equation resulting from approximation')", () => {
  const weighing = byKey("weighing-instrument");
  const scenario = weighing.previewScenarios.find(
    (item) => item.key === "aproximacao_h1",
  );
  if (!scenario) throw new Error("no H1 approximation scenario");

  it("prints f(x) = a₁·x with a₁ and u(a₁) to three digits of u, the range of the indications, the approximated error and its U at each load with the shared part added back, k, and how", () => {
    const data = printed(attempt(weighing, scenario.inputs));
    const [fit] = data.curveFits ?? [];
    expect(fit).toMatchObject({
      title: "Erro de indicação aproximado por uma reta pela origem (E_appr)",
      xUnit: "g",
      unit: "g",
      parameters: [
        {
          symbol: "a₁",
          value: "0,00000671",
          standardUncertainty: "0,00000243",
        },
      ],
      points: [
        { x: "50,0004", value: "0,00034", expandedUncertainty: "0,00024" },
        { x: "100,0006", value: "0,00067", expandedUncertainty: "0,00049" },
        { x: "150,0009", value: "0,00101", expandedUncertainty: "0,00073" },
        { x: "220,0014", value: "0,0015", expandedUncertainty: "0,0011" },
      ],
    });
    expect(fit?.statements).toEqual([
      "A aproximação f(x) = a₁·x, ajustada por mínimos quadrados aos 4 pontos de calibração, cada um ponderado pelo inverso do quadrado da sua incerteza-padrão, vale para Indicação no ensaio de erro (I) de 50,0004 g a 220,0014 g.",
      "A incerteza expandida do valor aproximado em cada ponto é U = k·u, com k = 2,00, para uma probabilidade de abrangência de aproximadamente 95 %; ela não inclui a incerteza da leitura em que a aproximação é usada.",
      "Os pontos de calibração partilham Massa convencional dos padrões, Empuxo do ar, Deriva dos padrões, que respondem por até 87,2 % da variância de um ponto; o ajuste pondera os pontos como independentes, e as incertezas da aproximação somam de volta essa parte partilhada como totalmente correlacionada entre os pontos, sem a redução que o ajuste lhe dá, de modo que não ficam subestimadas.",
    ]);
  });

  it.each(CERTIFICATE_LANGUAGES)(
    "in %s every sentence is filled and every number written in the certificate's language",
    (language) => {
      const data = printed(
        attempt(weighing, scenario.inputs, () => {}, { language }),
      );
      const [fit] = data.curveFits ?? [];
      expect(fit?.statements).toHaveLength(3);
      for (const statement of [
        ...(fit?.statements ?? []),
        ...(fit?.secondaryStatements ?? []),
      ]) {
        expect(statement).not.toMatch(/\{[a-z]+\}/);
      }
      expect(fit?.statements[0]).toContain("f(x) = a₁·x");
      expect(fit?.points).toHaveLength(4);
    },
  );

  it("is not printed where the calibration has one point, and the rest of the certificate stands", () => {
    const inputs = weighing.previewScenarios[0]?.inputs ?? {};
    expect(printed(attempt(weighing, inputs)).curveFits).toBeUndefined();
  });

  it("prints an approximation whose points scatter more than their stated uncertainties explain: refitted with the scatter's standard deviation added to each point (cg-18 C2.2-18b, C2.2-18c), and says so with s in the result's unit, in the primary and the secondary language", () => {
    const rows: unknown = scenario.inputs.pontos_pesagem;
    if (!Array.isArray(rows)) throw new Error("no points");
    const inputs = {
      ...scenario.inputs,
      pontos_pesagem: rows.map((row: unknown, index) =>
        index === 1 && typeof row === "object" && row !== null
          ? { ...row, indicacao: 100.0026 }
          : row,
      ),
    };
    const data = printed(attempt(weighing, inputs));
    const [fit] = data.curveFits ?? [];
    expect(fit).toMatchObject({
      parameters: [
        {
          symbol: "a₁",
          value: "0,00000890",
          standardUncertainty: "0,00000500",
        },
      ],
      points: [
        { x: "50,0004", value: "0,00045", expandedUncertainty: "0,00050" },
        { x: "100,0026", value: "0,0009", expandedUncertainty: "0,0010" },
        { x: "150,0009", value: "0,0013", expandedUncertainty: "0,0015" },
        { x: "220,0014", value: "0,0020", expandedUncertainty: "0,0022" },
      ],
    });
    expect(fit?.statements[1]).toBe(
      "Os pontos se dispersam em torno da aproximação mais do que as suas incertezas-padrão explicam; por isso, o desvio-padrão dessa dispersão, s = 0,0012 g, foi combinado em quadratura com a incerteza-padrão de cada ponto, e a aproximação foi ajustada novamente com as incertezas resultantes.",
    );
    expect(fit?.statements).toHaveLength(4);
    const [bilingual] =
      printed(attempt(weighing, inputs, () => {}, { language: "de+en" }))
        .curveFits ?? [];
    expect(bilingual?.statements[1]).toMatch(
      /^Die Punkte streuen stärker um die Näherung, .* s = 0,0012 g, /,
    );
    expect(bilingual?.secondaryStatements?.[1]).toMatch(
      /^The points scatter about the approximation .* s = 0[.,]0012 g, /,
    );
  });

  it.each(CERTIFICATE_LANGUAGES)(
    "in %s the scattered fit's sentence is filled, with s in the certificate's number format",
    (language) => {
      const rows: unknown = scenario.inputs.pontos_pesagem;
      if (!Array.isArray(rows)) throw new Error("no points");
      const inputs = {
        ...scenario.inputs,
        pontos_pesagem: rows.map((row: unknown, index) =>
          index === 1 && typeof row === "object" && row !== null
            ? { ...row, indicacao: 100.0026 }
            : row,
        ),
      };
      const [fit] =
        printed(attempt(weighing, inputs, () => {}, { language })).curveFits ??
        [];
      const statement = fit?.statements[1] ?? "";
      expect(statement).not.toMatch(/\{[a-z]+\}/);
      expect(statement).toMatch(/s = 0[.,]0012 g/);
    },
  );
});

describe("the reviewer's role cases: a relation the numbers do not satisfy is refused", () => {
  const frequency = byKey("frequency-indication");
  const inputs = frequency.previewScenarios[0]?.inputs ?? {};

  it("the shipped template at 95 % states t(0.95, 8)", () => {
    const data = printed(attempt(frequency, inputs, atProbability("0.95")));
    expect(data.uncertaintyStatement).toContain("k = 2,31");
    expect(data.uncertaintyStatement).toContain("ν(eff) = 8 ");
  });

  it("R1: k = max(3, t) does not compile", () => {
    const result = attempt(frequency, inputs, (draft) => {
      asWorksheet(draft);
      formulaOf(draft, "fator_k").expression =
        "max(3, student_t_inverse_2t(1 - coverage_probability, veff))";
    });
    expect(result).toEqual({
      compiled: false,
      codes: ["REPORTING_COVERAGE_FACTOR_LITERAL"],
    });
  });

  it("R2: U written as 2·u_c beside the t factor is refused", () => {
    const result = attempt(frequency, inputs, (draft) => {
      asWorksheet(draft);
      formulaOf(draft, "u_expandida").expression = "2 * u_combinada";
    });
    expect(result.compiled && result.warnings).toContain(
      "REPORTING_EXPANDED_UNCERTAINTY_NOT_K_TIMES_UC",
    );
    expect(gapsOf(result)).toEqual([
      expect.objectContaining({
        gap: "expanded_uncertainty_not_k_times_uc",
        tableKey: "pontos_rotacao",
        row: 0,
      }),
    ]);
  });

  it("R6: k = t · 1.1 is refused: it is not the factor of the probability", () => {
    const result = attempt(frequency, inputs, (draft) => {
      asWorksheet(draft);
      formulaOf(draft, "fator_k").expression =
        "student_t_inverse_2t(1 - coverage_probability, veff) * 1.1";
    });
    expect(gapsOf(result)).toEqual([
      {
        gap: "coverage_factor_not_of_probability",
        tableKey: "pontos_rotacao",
        tableLabel: "Pontos de calibração de rotação",
        phase: null,
        row: 0,
        point: { value: "1500", unit: "rpm" },
        coverageFactor: "2.60",
        expectedCoverageFactor: "2.37",
        probability: "0.9545",
        effectiveDegreesOfFreedom: "8",
      },
    ]);
  });

  it("R7: k = 2 + 0·p is refused", () => {
    const result = attempt(frequency, inputs, (draft) => {
      asWorksheet(draft);
      formulaOf(draft, "fator_k").expression = "2 + 0 * coverage_probability";
    });
    expect(gapsOf(result)).toEqual([
      expect.objectContaining({
        gap: "coverage_factor_not_of_probability",
        coverageFactor: "2.00",
        expectedCoverageFactor: "2.37",
      }),
    ]);
  });

  it("R8: a fixed factor of 2 with U = 3·u_c is refused", () => {
    const result = attempt(frequency, inputs, (draft) => {
      asWorksheet(draft);
      draft.coverage = { kind: "factor", factor: "2", probability: "0.9545" };
      draft.formulas = draft.formulas.filter(
        (formula) => formula.key !== "fator_k",
      );
      formulaOf(draft, "u_expandida").expression =
        "3 * u_combinada + 0 * coverage_factor";
    });
    expect(gapsOf(result)).toEqual([
      expect.objectContaining({ gap: "expanded_uncertainty_not_k_times_uc" }),
    ]);
  });

  it("R8b: a fixed factor of 2 is refused below the reliable ν(eff), where t at ν(eff) = 8 is 2,37", () => {
    const result = attempt(frequency, inputs, (draft) => {
      asWorksheet(draft);
      draft.coverage = { kind: "factor", factor: "2", probability: "0.9545" };
      draft.formulas = draft.formulas.filter(
        (formula) => formula.key !== "fator_k",
      );
      formulaOf(draft, "u_expandida").expression =
        "coverage_factor * u_combinada";
    });
    expect(gapsOf(result)).toEqual([
      expect.objectContaining({
        gap: "fixed_coverage_factor_too_small",
        coverageFactor: "2.00",
        requiredCoverageFactor: "2.37",
        probability: "0.9545",
        effectiveDegreesOfFreedom: "8",
      }),
    ]);
  });

  it("R10: u_c declared on another output is caught by U = k · u_c", () => {
    const result = attempt(frequency, inputs, (draft) => {
      asWorksheet(draft);
      formulaOf(draft, "u_combinada").reporting = { role: "auxiliary" };
      formulaOf(draft, "u_repetibilidade").reporting = {
        role: "combined_standard_uncertainty",
      };
    });
    expect(gapsOf(result)).toEqual([
      expect.objectContaining({ gap: "expanded_uncertainty_not_k_times_uc" }),
    ]);
  });

  it("R11: U declared on u_c is caught by U = k · u_c", () => {
    const result = attempt(frequency, inputs, (draft) => {
      asWorksheet(draft);
      formulaOf(draft, "u_expandida").reporting = { role: "auxiliary" };
      formulaOf(draft, "u_combinada").reporting = {
        role: "expanded_uncertainty",
        includeInCertificate: true,
      };
      const variance = formulaOf(draft, "var_combinada");
      variance.reporting = { role: "combined_standard_uncertainty" };
      variance.outputUnit = "rpm";
    });
    expect(gapsOf(result)).toEqual([
      expect.objectContaining({ gap: "expanded_uncertainty_not_k_times_uc" }),
    ]);
  });

  it("R13: the shipped shape's literal 2 branch does not compile in a probability method", () => {
    const result = attempt(frequency, inputs, (draft) => {
      asWorksheet(draft);
      formulaOf(draft, "fator_k").expression =
        "if_zero(var_repetibilidade, 2, student_t_inverse_2t(1 - coverage_probability, veff))";
    });
    expect(result).toEqual({
      compiled: false,
      codes: ["REPORTING_COVERAGE_FACTOR_LITERAL"],
    });
  });
});

const DECIMAL_POINT_LANGUAGES: ReadonlySet<CertificateLanguage> = new Set([
  "en",
  "es-MX",
]);

describe("ν(eff) with decimals reads in each certificate language's number format", () => {
  for (const language of CERTIFICATE_LANGUAGES) {
    it(language, () => {
      const data = printed(volumeAtTwoDegreesOfFreedom({ language }));
      const [row] = data.resultTables.flatMap((table) => table.rows);
      const separator = DECIMAL_POINT_LANGUAGES.has(language) ? "." : ",";
      const dof = `2${separator}124`;
      const factor = `4${separator}27`;
      expect(row?.effectiveDegreesOfFreedom).toBe(dof);
      expect(row?.coverageFactor).toBe(factor);
      expect(row?.point).toBe(`100${separator}00 mL`);
      expect(data.uncertaintyStatement).toContain(`k = ${factor}`);
      expect(data.uncertaintyStatement).toContain(`ν(eff) = ${dof} `);
    });
  }
});

const MASS_BALANCE_NOMINALS = ["1", "10", "100"];

const MASS_BALANCE_DATA = {
  pontos_indicacao: MASS_BALANCE_NOMINALS.map((nominal, index) => ({
    carga_nominal: nominal,
    valor_padrao: nominal,
    composicao: `peso ${nominal} g`,
    divisao: "0.001",
    incerteza_padrao_pesos: "0.0001",
    efeito_empuxo: "0.00001",
    deriva_pesos: "0.00005",
    antes_leitura_1: `${nominal}.00${index % 3}`,
    antes_leitura_2: `${nominal}.001`,
    antes_leitura_3: `${nominal}.002`,
    apos_leitura_1: `${nominal}.000`,
    apos_leitura_2: `${nominal}.001`,
    apos_leitura_3: `${nominal}.000`,
  })),
  repetibilidade: [
    {
      condicao: "meia carga",
      leitura_1: "100.001",
      leitura_2: "100.002",
      leitura_3: "100.000",
      leitura_4: "100.001",
      leitura_5: "100.003",
      apos_leitura_1: "100.000",
      apos_leitura_2: "100.001",
      apos_leitura_3: "100.000",
      apos_leitura_4: "100.001",
      apos_leitura_5: "100.000",
    },
  ],
  excentricidade: ["A", "B", "C", "D", "E"].map((posicao, index) => ({
    posicao,
    antes: `100.00${index}`,
    apos: `100.00${index % 2}`,
  })),
  divisao_zero: "0.001",
  carga_excentricidade: "100",
};

function massBalanceCertificate(
  language: (typeof LANGUAGES)[number],
  data: Record<string, unknown> = MASS_BALANCE_DATA,
) {
  const { source, translations } = massBalance.localization;
  const localized = localizeTemplateSource(
    source,
    language === "pt-BR" ? undefined : translations[language],
  );
  const draft = massBalance.buildDraft({ language });
  const compiled = compileMethodDraft(draft, { engine });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const dataFields = MethodInputFieldSchema.array().parse(localized.dataFields);
  const { execution, results } = runOfficialExecution(compiled.method, {
    data,
    dataFields,
    calibrationPhases: null,
    engine,
  });
  expect(execution.ok).toBe(true);
  const job: CertificateJobData = {
    ...certificateJob(byKey("weighing-instrument"), data, results),
    methodSnapshot: {
      methodId: 1,
      methodName: localized.name,
      methodVersion: 1,
      dataFields,
      formulas: MethodFormulaSchema.array().parse(localized.formulas),
      measurementModels: MethodMeasurementModelSchema.array().parse(
        localized.measurementModels ?? [],
      ),
    },
  };
  return buildCertificateLayoutData(job, { language });
}

describe("the mass-balance certificate where the buoyancy term dominates", () => {
  const withBuoyancy = (halfWidth: string) => ({
    ...MASS_BALANCE_DATA,
    pontos_indicacao: MASS_BALANCE_DATA.pontos_indicacao.map((point) => ({
      ...point,
      efeito_empuxo: halfWidth,
    })),
  });
  const dominated = withBuoyancy("0.05");

  it("states k of the rectangular distribution and says so, with no ν(eff), where the others are well within 0.114 of it", () => {
    const layout = massBalanceCertificate("pt-BR", dominated);
    if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
    const rows = layout.data.resultTables.flatMap((table) => table.rows);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.coverageFactor === "1,65")).toBe(true);
    expect(rows.every((row) => !row.effectiveDegreesOfFreedom)).toBe(true);
    expect(layout.data.uncertaintyStatement).toContain(
      "k = 1,65, o qual foi obtido da distribuição retangular da contribuição que domina a incerteza combinada",
    );
  });

  it("says it in English too", () => {
    const layout = massBalanceCertificate("en", dominated);
    if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
    expect(layout.data.uncertaintyStatement).toContain(
      "derived from the rectangular distribution of the contribution that dominates",
    );
  });

  it("keeps Student's factor and says the interval covers more, where the others are above 0.114 of the dominant term and the rectangular factor would cover less than 94.95 %", () => {
    const layout = massBalanceCertificate("en", withBuoyancy("0.009"));
    if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
    const [before] = layout.data.resultTables;
    expect(before?.rows.map((row) => row.coverageFactor)).toEqual([
      "2.00",
      "2.00",
      "2.00",
    ]);
    expect(layout.data.uncertaintyStatement).toContain(
      "Results before adjustment: The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k = 2.00, which for a t-distribution",
    );
    expect(layout.data.uncertaintyStatement).toContain(
      "Where a contribution with a rectangular distribution dominates the combined uncertainty, the t-distribution factor is larger than that distribution's, and the coverage probability of the interval is higher than approximately 95 %.",
    );
  });
});

describe("the mass-balance method certifies the same numbers in each language", () => {
  const reference = massBalanceCertificate("pt-BR");
  for (const language of LANGUAGES) {
    it(language, () => {
      const layout = massBalanceCertificate(language);
      if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
      if (!reference.ok) throw new Error(JSON.stringify(reference.reasons));
      const figures = (tables: typeof layout.data.resultTables) =>
        tables.flatMap((table) =>
          table.rows.map((row) => [
            sameNumber(row.error),
            sameNumber(row.expandedUncertainty),
            sameNumber(row.coverageFactor),
            sameNumber(row.effectiveDegreesOfFreedom),
          ]),
        );
      expect(layout.data.resultTables.length).toBeGreaterThan(0);
      expect(figures(layout.data.resultTables)).toEqual(
        figures(reference.data.resultTables),
      );
      if (language !== "pt-BR") {
        const texts = [
          layout.data.uncertaintyStatement ?? "",
          ...layout.data.resultTables.map((table) => table.title),
        ];
        expect(texts.filter((text) => PORTUGUESE.test(text))).toEqual([]);
      }
    });
  }
});

describe("the mass-balance certificate prints repeatability and eccentricity from the columns the method declares", () => {
  for (const language of LANGUAGES) {
    it(language, () => {
      const layout = massBalanceCertificate(language);
      if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
      const { repeatability, eccentricity } = layout.data;
      const conditions = MASS_BALANCE_DATA.repetibilidade.map(
        (row) => row.condicao,
      );
      expect(repeatability?.unit).toBe("g");
      expect(repeatability?.rows.map((row) => row.phase)).toEqual(conditions);
      expect(
        repeatability?.rows.map((row) => row.readings.map(sameNumber)),
      ).toEqual(
        MASS_BALANCE_DATA.repetibilidade.map((row) =>
          [
            row.leitura_1,
            row.leitura_2,
            row.leitura_3,
            row.leitura_4,
            row.leitura_5,
          ].map(sameNumber),
        ),
      );
      expect(repeatability?.rows.every((row) => row.value !== null)).toBe(true);
      expect(eccentricity?.unit).toBe("g");
      expect(eccentricity?.rows.map((row) => row.position)).toEqual([
        "A",
        "B",
        "C",
        "D",
        "E",
      ]);
      expect(
        eccentricity?.rows.map((row) => [
          sameNumber(row.before),
          sameNumber(row.after),
        ]),
      ).toEqual(
        MASS_BALANCE_DATA.excentricidade.map((row) => [
          sameNumber(row.antes),
          sameNumber(row.apos),
        ]),
      );
    });
  }
});
