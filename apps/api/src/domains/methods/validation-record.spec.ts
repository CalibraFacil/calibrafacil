import { describe, expect, it } from "vitest";
import {
  RECORD_DIAGNOSTIC_CODES,
  renderMethodValidationRecordHtml,
} from "@calibra-facil/documents";
import { DIAGNOSTIC_CODES } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  runMonteCarloValidation,
} from "@calibra-facil/method-definition";
import { TEMPLATE_REGISTRY } from "@calibra-facil/method-templates";
import { PRIVACY_DOCUMENT_LANGUAGES } from "@calibra-facil/contracts";
import { testMethodEngine } from "../../../test/method-engine";
import {
  methodValidationRecordData,
  storedDraft,
  type StoredMethodEvent,
  type StoredMethodVersion,
  type ValidationRecordSource,
} from "./validation-record";

const template = TEMPLATE_REGISTRY["weighing-instrument"];

const SCENARIOS = template.previewScenarios.map((scenario) => ({
  key: scenario.key,
  label: scenario.label,
  inputs: scenario.inputs,
}));

function withBuoyancy(standardUncertainty: number) {
  return template.productDefinition.measurementModels.map((model) => ({
    ...model,
    quantities: (model.quantities ?? []).map((quantity) =>
      typeof quantity === "object" &&
      quantity !== null &&
      "symbol" in quantity &&
      quantity.symbol === "dm_B"
        ? {
            ...quantity,
            uncertainty: { kind: "standard", standardUncertainty },
          }
        : quantity,
    ),
  }));
}

function publishedVersion(
  id: number,
  version: number,
  measurementModels: unknown,
): StoredMethodVersion {
  const definition = template.productDefinition;
  const row: StoredMethodVersion = {
    id,
    name: template.defaultName,
    version,
    status: "PUBLISHED",
    templateKey: template.key,
    templateVersion: template.templateVersion,
    dataFields: definition.dataFields,
    variableBindings: [],
    formulas: definition.formulas,
    measurementModels,
    coverage: definition.coverage ?? null,
    pooledRepeatabilities: [],
    curveFits: definition.curveFits,
    validations: [],
    certificateContent: definition.certificateContent ?? null,
    methodFingerprint: null,
    publicationEvidence: null,
    monteCarloValidation: null,
  };
  const scenarios = SCENARIOS;
  const compiled = compileMethodDraft(storedDraft(row), {
    engine: testMethodEngine,
    requirePublishable: true,
    previewScenarios: scenarios,
    includePreviewScenariosInFingerprint: false,
  });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const fingerprint = compiled.method.methodFingerprint;
  return {
    ...row,
    methodFingerprint: fingerprint,
    publicationEvidence: JSON.parse(
      JSON.stringify({
        methodId: String(id),
        version,
        methodFingerprint: fingerprint,
        engineVersion: compiled.method.engine.engineVersion,
        engineContractVersion: compiled.method.engine.contractVersion,
        engineModuleSha256: compiled.method.engine.moduleSha256,
        applicationRelease: "2026.12.21",
        compiledAt: "2026-12-01T12:00:00.000Z",
        previewScenarios: scenarios,
        previewResults: compiled.previewResults,
        diagnostics: compiled.diagnostics,
        publicationFingerprint: "publication:test",
      }),
    ),
  };
}

const VERSION_1 = publishedVersion(
  41,
  1,
  template.productDefinition.measurementModels,
);
const VERSION_2 = publishedVersion(42, 2, withBuoyancy(0.0005));

function event(
  id: number,
  action: string,
  at: string,
  changes: unknown = null,
): StoredMethodEvent {
  return {
    id,
    action,
    changes,
    performedByName: id % 2 === 0 ? "Ana Revisora" : "Bruno Autor",
    performedAt: new Date(at),
  };
}

function source(
  overrides: Partial<ValidationRecordSource> = {},
): ValidationRecordSource {
  return {
    labName: "Laboratório Exemplo",
    timeZone: "America/Sao_Paulo",
    scope: {
      at: "2026-12-03T12:00:00.000Z",
      inside: true,
      reason: "inside",
      lines: 2,
    },
    method: VERSION_2,
    previous: VERSION_1,
    previousVersion: 1,
    events: [
      event(1, "new_version", "2026-11-30T12:00:00.000Z"),
      event(2, "technical_review", "2026-12-01T12:00:00.000Z"),
      event(4, "publish", "2026-12-02T12:00:00.000Z"),
    ],
    templateAwaitsValidation: true,
    templateName: template.defaultName,
    ...overrides,
  };
}

function recordOf(input: ValidationRecordSource) {
  const outcome = methodValidationRecordData(
    input,
    testMethodEngine,
    (id) => id,
  );
  if (!outcome.ok) throw new Error(outcome.reason);
  return outcome.data;
}

describe("the validation record of a method version", () => {
  it("generated twice from the same stored version, it is byte-identical in every document language", () => {
    for (const language of PRIVACY_DOCUMENT_LANGUAGES) {
      const first = renderMethodValidationRecordHtml(recordOf(source()), {
        language,
      });
      const second = renderMethodValidationRecordHtml(recordOf(source()), {
        language,
      });
      expect(second).toBe(first);
      expect(first).toContain(VERSION_2.methodFingerprint ?? "missing");
    }
  });

  it("states the numbers a fresh evaluation of the stored definition and scenarios gives", () => {
    const record = recordOf(source());
    const recomputed = compileMethodDraft(storedDraft(VERSION_2), {
      engine: testMethodEngine,
      previewScenarios: SCENARIOS,
      includePreviewScenariosInFingerprint: false,
    });
    if (!recomputed.ok) throw new Error("the stored version does not compile");
    expect(recomputed.method.methodFingerprint).toBe(
      record.identity.methodFingerprint,
    );
    const [scenario] = record.scenarios;
    const [result] = scenario?.results ?? [];
    const fresh = recomputed.previewResults[0]?.measurementModelResults[0];
    const row = Array.isArray(fresh?.result) ? fresh.result[0] : fresh?.result;
    expect(result).toMatchObject({
      modelKey: "erro_indicacao",
      row: 0,
      value: row?.value,
      combinedStandardUncertainty: row?.combinedStandardUncertainty,
      effectiveDegreesOfFreedom: row?.effectiveDegreesOfFreedom,
      coverageFactor: row?.coverageFactor,
      expandedUncertainty: row?.expandedUncertainty,
    });
    expect(result?.budget.map((line) => line.symbol)).toContain("dm_B");
    expect(record.identity).toMatchObject({
      applicationRelease: "2026.12.21",
      engineVersion: "1.4.0",
      contractVersion: "1.4",
    });
  });

  it("lists, numerically, what moved from the previous version on this version's scenarios", () => {
    const record = recordOf(source());
    expect(record.changes).toMatchObject({
      kind: "compared",
      previousVersion: 1,
      sameDefinition: false,
      unevaluated: [],
    });
    if (record.changes.kind !== "compared") return;
    const moved = new Set(
      record.changes.changes.map((change) => change.quantity),
    );
    expect(moved).toEqual(new Set(["u_c", "nu_eff", "k", "U"]));
    const expanded = record.changes.changes.find(
      (change) => change.quantity === "U",
    );
    expect(Number(expanded?.before)).toBeGreaterThan(Number(expanded?.after));
  });

  it("a first version says so, and an unchanged copy changes nothing", () => {
    expect(
      recordOf(source({ previous: null, previousVersion: null })).changes,
    ).toEqual({ kind: "first" });
    const copy = recordOf(
      source({ method: VERSION_1, previous: VERSION_1, previousVersion: 1 }),
    );
    expect(copy.changes).toMatchObject({
      kind: "compared",
      sameDefinition: true,
      changes: [],
    });
  });

  it("states the laboratory's own validation of this fingerprint, with each comparison's Eₙ, and nothing for another fingerprint", () => {
    const [scenario] = SCENARIOS;
    const validation = {
      intendedUse: "Balanças classe II até 200 g",
      requirements: "U ≤ 0,005 g no ponto de 100 g",
      reference: "Certificado RBC 1234 de uma balança de referência",
      comparisons: [
        {
          scenarioKey: scenario?.key ?? "",
          resultKey: "erro_indicacao",
          row: 0,
          referenceValue: "0.0010",
          referenceExpandedUncertainty: "0.0020",
        },
      ],
      statement: "Adequado ao uso pretendido",
    };
    const record = recordOf(
      source({
        events: [
          event(1, "publish", "2026-12-02T12:00:00.000Z"),
          event(3, "laboratory_validation", "2026-12-03T12:00:00.000Z", {
            methodFingerprint: VERSION_2.methodFingerprint,
            validation,
          }),
        ],
      }),
    );
    expect(record.laboratoryValidation).toMatchObject({
      statement: "Adequado ao uso pretendido",
      recordedBy: "Bruno Autor",
      comparisons: [{ row: 0, agrees: true }],
    });
    const other = recordOf(
      source({
        events: [
          event(3, "laboratory_validation", "2026-12-03T12:00:00.000Z", {
            methodFingerprint: VERSION_1.methodFingerprint,
            validation,
          }),
        ],
      }),
    );
    expect(other.laboratoryValidation).toBeNull();
    expect(
      renderMethodValidationRecordHtml(other, { language: "en" }),
    ).toContain("The laboratory has not recorded its validation");
  });

  it("states whether the version is inside the accredited scope as a statement at the time it is generated, from the scope lines and the laboratory's validation", () => {
    const inside = renderMethodValidationRecordHtml(recordOf(source()), {
      language: "pt-BR",
    });
    expect(inside).toContain(
      "linhas do escopo vigente que cobrem este método: 2",
    );
    expect(inside).toContain("É uma declaração naquele momento");
    const notValidated = renderMethodValidationRecordHtml(
      recordOf(
        source({
          scope: {
            at: "2026-12-03T12:00:00.000Z",
            inside: false,
            reason: "not_validated",
            lines: 2,
          },
        }),
      ),
      { language: "en" },
    );
    expect(notValidated).toContain(
      "validation of this version is not recorded",
    );
    for (const language of PRIVACY_DOCUMENT_LANGUAGES) {
      const html = renderMethodValidationRecordHtml(
        recordOf(
          source({
            scope: {
              at: "2026-12-03T12:00:00.000Z",
              inside: false,
              reason: "no_scope_line",
              lines: 0,
            },
          }),
        ),
        { language },
      );
      expect(html).not.toContain("no_scope_line");
    }
  });

  it("refuses a version with no review or publication evidence", () => {
    expect(
      methodValidationRecordData(
        source({ method: { ...VERSION_2, publicationEvidence: null } }),
        testMethodEngine,
        (id) => id,
      ),
    ).toEqual({ ok: false, reason: "no_evidence" });
  });

  it("prints the Monte Carlo validation with each endpoint's side and state, the basis of δ, and, for a run short only by the t distribution of a Type A input, what the two documents do and who confirmed it, in every document language", () => {
    const compiled = compileMethodDraft(storedDraft(VERSION_2), {
      engine: testMethodEngine,
      requirePublishable: true,
      previewScenarios: SCENARIOS,
      includePreviewScenariosInFingerprint: false,
    });
    if (!compiled.ok) throw new Error("compile");
    const validation = runMonteCarloValidation({
      method: compiled.method,
      scenarios: SCENARIOS,
      engine: testMethodEngine,
      ranBy: "user-ana",
      ranAt: "2026-12-02T10:00:00.000Z",
    });
    expect(validation.verdict).toBe("optimisticTypeA");
    const stored = (confirmed: boolean) =>
      recordOf(
        source({
          method: {
            ...VERSION_2,
            monteCarloValidation: JSON.parse(JSON.stringify(validation)),
            publicationEvidence: {
              ...(typeof VERSION_2.publicationEvidence === "object"
                ? VERSION_2.publicationEvidence
                : {}),
              monteCarloConfirmation: confirmed
                ? {
                    finding: "optimisticTypeA",
                    confirmedBy: "user-bruno",
                    confirmedAt: "2026-12-02T12:00:00.000Z",
                  }
                : null,
            },
          },
        }),
      );
    const record = stored(true);
    expect(record.monteCarlo?.runs[0]).toMatchObject({
      outcome: "optimisticTypeA",
      deltaBasis: "gum",
      low: { direction: "shorter", state: "beyond" },
      high: { direction: "shorter", state: "beyond" },
      typeA: {
        quantities: [
          {
            symbol: "dI_rep",
            readings: "1",
            degreesOfFreedom: "4",
            series: "stated",
          },
        ],
        asNormal: "validated",
      },
    });
    expect(record.monteCarlo?.confirmation).toEqual({
      finding: "optimisticTypeA",
      by: "user-bruno",
      at: "2026-12-02T12:00:00.000Z",
    });
    const english = renderMethodValidationRecordHtml(record, {
      language: "en",
    });
    expect(english).toContain("from u_c of the GUM result");
    expect(english).toContain("Lower: shorter by");
    expect(english).toContain("beyond δ");
    expect(english).toContain(
      "y ± U falls short of the Monte Carlo interval only through the Type A evaluation of dI_rep (the standard deviation of one reading, with 4 degrees of freedom)",
    );
    expect(english).toContain("JCGM 101:2008 (6.4.9)");
    expect(english).toContain("user-bruno confirmed this difference");
    expect(
      renderMethodValidationRecordHtml(stored(false), { language: "en" }),
    ).toContain("No approver has confirmed this difference yet");
    for (const language of PRIVACY_DOCUMENT_LANGUAGES) {
      const html = renderMethodValidationRecordHtml(record, { language });
      expect(html).not.toMatch(/optimisticTypeA|deltaBasis|undefined/);
      expect(html).toContain("dI_rep");
    }
    const optimistic = (confirmed: boolean) =>
      renderMethodValidationRecordHtml(
        {
          ...record,
          monteCarlo: record.monteCarlo
            ? {
                ...record.monteCarlo,
                verdict: "optimistic",
                confirmation: confirmed
                  ? {
                      finding: "optimistic",
                      by: "user-bruno",
                      at: "2026-12-02T12:00:00.000Z",
                    }
                  : null,
              }
            : null,
        },
        { language: "en" },
      );
    expect(optimistic(true)).toContain("user-bruno confirmed, at approval on");
    expect(optimistic(false)).toContain(
      "No approver has confirmed this optimistic result yet",
    );
  }, 120_000);

  it("prints the fitted curve of the four-load scenario with its equation, its chi-squared test and its parameter, in every document language", () => {
    const record = recordOf(source());
    const scenario = record.scenarios.find(
      (item) => item.key === "aproximacao_h1",
    );
    expect(scenario?.fits).toEqual([
      expect.objectContaining({
        equation: "f(x) = a₁·x",
        uncertainty: "stated",
        points: 4,
        refit: null,
        degreesOfFreedom: "3",
      }),
    ]);
    expect(
      record.scenarios.find((item) => item.key === "ponto_100g_h1")?.fits,
    ).toEqual([]);
    for (const language of PRIVACY_DOCUMENT_LANGUAGES) {
      const html = renderMethodValidationRecordHtml(record, { language });
      expect(html).toContain("f(x) = a₁·x");
      expect(html).toContain("C2.2-2a");
    }
  });

  it("every diagnostic the engine can return has its sentence in the record, so none is printed as a code", () => {
    expect([...RECORD_DIAGNOSTIC_CODES].toSorted()).toEqual(
      Object.keys(DIAGNOSTIC_CODES).toSorted(),
    );
  });

  it("prints no engine code and no method key: diagnostics are named, and expressions read with their labels, in every document language", () => {
    for (const language of PRIVACY_DOCUMENT_LANGUAGES) {
      const html = renderMethodValidationRecordHtml(recordOf(source()), {
        language,
      });
      expect(html).not.toMatch(/DIAG_[A-Z_]+/);
      expect(html).not.toMatch(/\bmaior_variancia\b/);
      expect(html).not.toMatch(/\bpontos_pesagem\b/);
      expect(html).not.toMatch(/\bleitura_1\b/);
    }
    const portuguese = renderMethodValidationRecordHtml(recordOf(source()), {
      language: "pt-BR",
    });
    expect(portuguese).toContain(
      "“Maior variância do ensaio de repetibilidade (s²)”",
    );
  });
});
