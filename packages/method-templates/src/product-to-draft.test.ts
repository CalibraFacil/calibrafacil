import type {
  MethodAcceptanceCriterion,
  MethodDraft,
  TableInput,
} from "@calibra-facil/method-definition";
import { describe, expect, it } from "vitest";

import { buildDraftFromProduct } from "./product-to-draft";
import type { ProductDraftSource } from "./product-to-draft";

function toRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Expected a plain object, got ${typeof value}`);
  }
  return Object.fromEntries(Object.entries(value));
}

function getTableInput(draft: MethodDraft, index: number): TableInput {
  const inp = draft.inputs[index];
  if (!inp) throw new Error(`No input at index ${index}`);
  if (inp.kind !== "table") {
    throw new Error(
      `Input at index ${index} has kind "${inp.kind}", expected "table"`,
    );
  }
  return inp;
}

function requireDefined<T>(value: T | undefined, name: string): T {
  if (value === undefined) throw new Error(`${name} was undefined`);
  return value;
}

function assertNoUndefined(value: unknown, path = ""): void {
  if (value === undefined) {
    throw new Error(`Found undefined at path "${path || "(root)"}"`);
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoUndefined(value[i], `${path}[${i}]`);
    }
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      assertNoUndefined(item, path ? `${path}.${key}` : key);
    }
  }
}

const ROW_SCOPE = { kind: "table_row", tableKey: "pontos_forca" } as const;

const forceColumns = [
  {
    key: "valor_referencia",
    label: "Força de referência (valor convencional)",
    type: "number",
    unit: "N",
    quantityKind: "reference",
    role: "standard_value",
    standardValue: {
      matchBy: "nominal",
      targetColumns: {
        value: "valor_referencia",
        expandedUncertainty: "incerteza_referencia",
        coverageFactor: "k_referencia",
      },
    },
  },
  {
    key: "incerteza_referencia",
    label: "Incerteza expandida do padrão (U)",
    type: "number",
    unit: "N",
    quantityKind: "uncertainty",
  },
  {
    key: "k_referencia",
    label: "Fator k do certificado do padrão",
    type: "number",
    quantityKind: "other",
  },
  {
    key: "resolucao",
    label: "Resolução do instrumento",
    type: "number",
    unit: "N",
    quantityKind: "resolution",
  },
  {
    key: "u_deriva",
    label: "Incerteza de deriva de sensibilidade (u_drift)",
    type: "number",
    unit: "N",
    quantityKind: "uncertainty",
  },
  {
    key: "u_temperatura",
    label: "Incerteza por efeito de temperatura (u_TCS)",
    type: "number",
    unit: "N",
    quantityKind: "uncertainty",
  },
  {
    key: "leitura_1",
    label: "Leitura 1",
    type: "number",
    unit: "N",
    quantityKind: "indication",
  },
  {
    key: "leitura_2",
    label: "Leitura 2",
    type: "number",
    unit: "N",
    quantityKind: "indication",
  },
  {
    key: "leitura_3",
    label: "Leitura 3",
    type: "number",
    unit: "N",
    quantityKind: "indication",
  },
];

const forceDataFields = [
  {
    key: "pontos_forca",
    label: "Pontos de calibração de força",
    type: "table",
    required: true,
    columns: forceColumns,
  },
];

const forceFormulas = [
  {
    outputKey: "media",
    label: "Indicação média",
    expression: "(leitura_1 + leitura_2 + leitura_3) / 3",
    scope: ROW_SCOPE,
    unit: "N",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "erro",
    label: "Erro de indicação (E)",
    expression: "media - valor_referencia",
    scope: ROW_SCOPE,
    unit: "N",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "desvio_padrao",
    label: "Desvio-padrão experimental",
    expression:
      "sqrt(((leitura_1 - media) ^ 2 + (leitura_2 - media) ^ 2 + (leitura_3 - media) ^ 2) / 2)",
    scope: ROW_SCOPE,
    unit: "N",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_repetibilidade",
    label: "Incerteza de repetibilidade (Tipo A)",
    expression: "desvio_padrao / sqrt(3)",
    scope: ROW_SCOPE,
    unit: "N",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_resolucao",
    label: "Incerteza da resolução",
    expression: "resolucao / sqrt(6)",
    scope: ROW_SCOPE,
    unit: "N",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_referencia",
    label: "Incerteza do padrão de referência",
    expression: "incerteza_referencia / k_referencia",
    scope: ROW_SCOPE,
    unit: "N",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_combinada",
    label: "Incerteza-padrão combinada",
    expression:
      "sqrt(u_repetibilidade ^ 2 + u_resolucao ^ 2 + u_referencia ^ 2 + u_deriva ^ 2 + u_temperatura ^ 2)",
    scope: ROW_SCOPE,
    unit: "N",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "veff",
    label: "Graus de liberdade efetivos (Welch–Satterthwaite)",
    expression:
      "if_zero(u_repetibilidade, 1000000000, (u_combinada ^ 4) / ((u_repetibilidade ^ 4) / 2))",
    scope: ROW_SCOPE,
    reporting: { role: "auxiliary", group: "uncertainty_budget" },
  },
  {
    outputKey: "fator_k",
    label: "Fator de abrangência (k)",
    expression:
      "if_zero(u_repetibilidade, 2, student_t_inverse_2t(0.0455, veff))",
    scope: ROW_SCOPE,
    reporting: {
      includeInCertificate: true,
      role: "coverage_factor",
      group: "calibration_result",
    },
  },
  {
    outputKey: "u_expandida",
    label: "Incerteza expandida (U)",
    expression: "fator_k * u_combinada",
    scope: ROW_SCOPE,
    unit: "N",
    reporting: {
      includeInCertificate: true,
      role: "expanded_uncertainty",
      group: "calibration_result",
    },
  },
];

const FORCE_SOURCE = {
  name: "Calibração de Força por Erro de Indicação",
  description: "Método de calibração de força para dinamômetros.",
  assetTypeId: "dinamometro",
  dataFields: forceDataFields,
  formulas: forceFormulas,
  validations: [],
  metadata: {
    validationStatus: "pending_revalidation",
    source: "method-templates:force-indication",
  },
} satisfies ProductDraftSource;

describe("REQ-P2D-001: sanitized method id via safeMethodId", () => {
  it("REQ-P2D-001: id starts with a letter when name is the source", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    expect(typeof draft.id).toBe("string");
    expect(/^[a-zA-Z]/.test(draft.id)).toBe(true);
    expect(/^[A-Za-z0-9_]+$/.test(draft.id)).toBe(true);
  });

  it("REQ-P2D-001: explicit numeric methodId is sanitized (digit-start → method_ prefix)", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, { methodId: 6 });
    expect(draft.id).toBe("method_6");
    expect(/^[a-zA-Z]/.test(draft.id)).toBe(true);
  });

  it("REQ-P2D-001: name with hyphens is sanitized to underscores", () => {
    const source = {
      ...FORCE_SOURCE,
      name: "method-with-hyphens",
    } satisfies ProductDraftSource;
    const draft = buildDraftFromProduct(source);
    expect(draft.id).toBe("method_with_hyphens");
    expect(/^[a-zA-Z]/.test(draft.id)).toBe(true);
    expect(/^[A-Za-z0-9_]+$/.test(draft.id)).toBe(true);
  });

  it("REQ-P2D-001: name starting with a digit gets method_ prefix", () => {
    const source = {
      ...FORCE_SOURCE,
      name: "123-numeric-start",
    } satisfies ProductDraftSource;
    const draft = buildDraftFromProduct(source);
    expect(draft.id).toBe("method_123_numeric_start");
    expect(/^[a-zA-Z]/.test(draft.id)).toBe(true);
  });

  it("REQ-P2D-001: string methodId that is already clean passes through unchanged", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, {
      methodId: "forceV2",
    });
    expect(draft.id).toBe("forceV2");
  });
});

describe("REQ-P2D-002: field mapping — keys and types preserved", () => {
  const draft = buildDraftFromProduct(FORCE_SOURCE, { methodId: 1 });

  it("REQ-P2D-002: the table field key is preserved as the first draft input", () => {
    const tableInput = getTableInput(draft, 0);
    expect(tableInput.kind).toBe("table");
    expect(tableInput.key).toBe("pontos_forca");
  });

  it("REQ-P2D-002: table input label is preserved", () => {
    const tableInput = getTableInput(draft, 0);
    expect(tableInput.label).toBe("Pontos de calibração de força");
  });

  it("REQ-P2D-002: table input columns are all mapped (9 numeric columns)", () => {
    const tableInput = getTableInput(draft, 0);
    expect(tableInput.columns).toHaveLength(forceColumns.length);
  });

  it("REQ-P2D-002: column keys are preserved verbatim", () => {
    const tableInput = getTableInput(draft, 0);
    const columnKeys = tableInput.columns.map((col) => col.key);
    const expectedKeys = forceColumns.map((col) => col.key);
    expect(columnKeys).toEqual(expectedKeys);
  });

  it("REQ-P2D-002: column labels are preserved verbatim", () => {
    const tableInput = getTableInput(draft, 0);
    for (let i = 0; i < forceColumns.length; i++) {
      const col = tableInput.columns[i];
      const expectedLabel = forceColumns[i]?.label;
      expect(requireDefined(col, `column[${i}]`).label).toBe(expectedLabel);
    }
  });

  it("REQ-P2D-002: all numeric column types are mapped to 'number'", () => {
    const tableInput = getTableInput(draft, 0);
    for (const col of tableInput.columns) {
      expect(col.type).toBe("number");
    }
  });

  it("REQ-P2D-002: standard_value role is preserved on valor_referencia column", () => {
    const tableInput = getTableInput(draft, 0);
    const valRefCol = tableInput.columns.find(
      (col) => col.key === "valor_referencia",
    );
    expect(requireDefined(valRefCol, "valor_referencia column").role).toBe(
      "standard_value",
    );
  });

  it("REQ-P2D-002: standardValue.matchBy is preserved on valor_referencia column", () => {
    const tableInput = getTableInput(draft, 0);
    const valRefCol = tableInput.columns.find(
      (col) => col.key === "valor_referencia",
    );
    expect(
      requireDefined(valRefCol, "valor_referencia column").standardValue
        ?.matchBy,
    ).toBe("nominal");
  });

  it("REQ-P2D-002: variable-binding scalar inputs are produced after the main field", () => {
    expect(draft.inputs.length).toBeGreaterThan(1);
    for (const input of draft.inputs.slice(1)) {
      expect(input.kind).toBe("scalar");
    }
  });

  it("REQ-P2D-002: environment bindings are appended (env_temperature, env_humidity, env_pressure)", () => {
    const keys = draft.inputs.map((inp) => inp.key);
    expect(keys).toContain("env_temperature");
    expect(keys).toContain("env_humidity");
    expect(keys).toContain("env_pressure");
  });
});

describe("REQ-P2D-003: formula mapping — identifiers preserved", () => {
  const draft = buildDraftFromProduct(FORCE_SOURCE, { methodId: 1 });

  it("REQ-P2D-003: formula count matches the product definition", () => {
    expect(draft.formulas).toHaveLength(forceFormulas.length);
  });

  it("REQ-P2D-003: formula keys come from outputKey (the primary identifier field)", () => {
    const draftKeys = draft.formulas.map((f) => f.key);
    const expectedKeys = forceFormulas.map((f) => f.outputKey);
    expect(draftKeys).toEqual(expectedKeys);
  });

  it("REQ-P2D-003: formula labels are preserved", () => {
    for (let i = 0; i < forceFormulas.length; i++) {
      const formula = draft.formulas[i];
      const expected = forceFormulas[i]?.label;
      expect(requireDefined(formula, `formula[${i}]`).label).toBe(expected);
    }
  });

  it("REQ-P2D-003: formula expressions are preserved verbatim", () => {
    for (let i = 0; i < forceFormulas.length; i++) {
      const formula = draft.formulas[i];
      const expected = forceFormulas[i]?.expression;
      expect(requireDefined(formula, `formula[${i}]`).expression).toBe(
        expected,
      );
    }
  });

  it("REQ-P2D-003: scope (table_row) is carried through for row-scoped formulas", () => {
    const firstFormula = requireDefined(draft.formulas[0], "formula[0]");
    const scope = requireDefined(firstFormula.scope, "formula[0].scope");
    expect(scope.kind).toBe("table_row");
    if (scope.kind !== "table_row") return;
    expect(scope.tableKey).toBe("pontos_forca");
  });

  it("REQ-P2D-003: reporting.role is preserved for a primary_result formula", () => {
    const erroFormula = requireDefined(
      draft.formulas.find((f) => f.key === "erro"),
      "erro formula",
    );
    expect(erroFormula.reporting?.role).toBe("primary_result");
  });

  it("REQ-P2D-003: reporting.includeInCertificate is preserved where set", () => {
    const erroFormula = requireDefined(
      draft.formulas.find((f) => f.key === "erro"),
      "erro formula",
    );
    expect(erroFormula.reporting?.includeInCertificate).toBe(true);
  });

  it("REQ-P2D-003: reporting.group is preserved (calibration_result)", () => {
    const erroFormula = requireDefined(
      draft.formulas.find((f) => f.key === "erro"),
      "erro formula",
    );
    expect(erroFormula.reporting?.group).toBe("calibration_result");
  });

  it("REQ-P2D-003: reporting.role is preserved for coverage_factor formula", () => {
    const kFormula = requireDefined(
      draft.formulas.find((f) => f.key === "fator_k"),
      "fator_k formula",
    );
    expect(kFormula.reporting?.role).toBe("coverage_factor");
  });

  it("REQ-P2D-003: reporting.role is preserved for expanded_uncertainty formula", () => {
    const uFormula = requireDefined(
      draft.formulas.find((f) => f.key === "u_expandida"),
      "u_expandida formula",
    );
    expect(uFormula.reporting?.role).toBe("expanded_uncertainty");
  });

  it("REQ-P2D-003: unit is carried through where provided (N)", () => {
    const erroFormula = requireDefined(
      draft.formulas.find((f) => f.key === "erro"),
      "erro formula",
    );
    expect(erroFormula.outputUnit).toBe("N");
  });

  it("REQ-P2D-003: all draft formulas have outputKind set to derived_quantity", () => {
    for (const formula of draft.formulas) {
      expect(formula.outputKind).toBe("derived_quantity");
    }
  });
});

describe("REQ-P2D-004: acceptance criteria / validations included", () => {
  it("REQ-P2D-004: empty validations produce empty acceptanceCriteria array", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    expect(draft.acceptanceCriteria).toEqual([]);
  });

  it("REQ-P2D-004: non-empty validations are mapped to acceptance criteria with correct count", () => {
    const sourceWithValidations = {
      ...FORCE_SOURCE,
      validations: [
        {
          expression: "erro < u_expandida",
          message: "Erro dentro da incerteza expandida",
          severity: "blocking",
        },
        {
          message: "Fator k deve ser positivo",
          leftExpression: "fator_k",
          operator: ">",
          rightExpression: "0",
          severity: "warning",
        },
      ],
    } satisfies ProductDraftSource;

    const draft = buildDraftFromProduct(sourceWithValidations);
    expect(draft.acceptanceCriteria).toHaveLength(2);
  });

  it("REQ-P2D-004: criterion keys follow the criterion_N pattern", () => {
    const sourceWithValidations = {
      ...FORCE_SOURCE,
      validations: [
        {
          expression: "erro < u_expandida",
          message: "Erro dentro da incerteza expandida",
        },
        {
          expression: "fator_k > 0",
          message: "k positivo",
        },
      ],
    } satisfies ProductDraftSource;

    const draft = buildDraftFromProduct(sourceWithValidations);
    const crit0 = requireDefined(
      draft.acceptanceCriteria[0],
      "acceptanceCriteria[0]",
    );
    const crit1 = requireDefined(
      draft.acceptanceCriteria[1],
      "acceptanceCriteria[1]",
    );
    expect(crit0.key).toBe("criterion_1");
    expect(crit1.key).toBe("criterion_2");
  });

  it("REQ-P2D-004: message is preserved as the criterion label and message", () => {
    const sourceWithValidations = {
      ...FORCE_SOURCE,
      validations: [
        {
          expression: "erro < u_expandida",
          message: "Erro dentro da incerteza expandida",
        },
      ],
    } satisfies ProductDraftSource;

    const draft = buildDraftFromProduct(sourceWithValidations);
    const crit = requireDefined(
      draft.acceptanceCriteria[0],
      "acceptanceCriteria[0]",
    ) satisfies MethodAcceptanceCriterion;
    expect(crit.label).toBe("Erro dentro da incerteza expandida");
    expect(crit.message).toBe("Erro dentro da incerteza expandida");
  });

  it("REQ-P2D-004: expression is preserved when validation provides direct expression", () => {
    const sourceWithValidations = {
      ...FORCE_SOURCE,
      validations: [
        {
          expression: "erro < u_expandida",
          message: "Erro dentro da incerteza expandida",
        },
      ],
    } satisfies ProductDraftSource;

    const draft = buildDraftFromProduct(sourceWithValidations);
    const crit = requireDefined(
      draft.acceptanceCriteria[0],
      "acceptanceCriteria[0]",
    );
    expect(crit.expression).toBe("erro < u_expandida");
  });

  it("REQ-P2D-004: leftExpression+operator+rightExpression is assembled into expression", () => {
    const sourceWithValidations = {
      ...FORCE_SOURCE,
      validations: [
        {
          leftExpression: "fator_k",
          operator: ">",
          rightExpression: "0",
          message: "k positivo",
        },
      ],
    } satisfies ProductDraftSource;

    const draft = buildDraftFromProduct(sourceWithValidations);
    const crit = requireDefined(
      draft.acceptanceCriteria[0],
      "acceptanceCriteria[0]",
    );
    expect(crit.expression).toBe("fator_k > 0");
  });

  it("REQ-P2D-004: severity 'warning' is preserved", () => {
    const sourceWithValidations = {
      ...FORCE_SOURCE,
      validations: [
        {
          expression: "u_combinada > 0",
          message: "u_c deve ser positivo",
          severity: "warning",
        },
      ],
    } satisfies ProductDraftSource;

    const draft = buildDraftFromProduct(sourceWithValidations);
    const crit = requireDefined(
      draft.acceptanceCriteria[0],
      "acceptanceCriteria[0]",
    );
    expect(crit.severity).toBe("warning");
  });

  it("REQ-P2D-004: unknown severity defaults to 'blocking'", () => {
    const sourceWithValidations = {
      ...FORCE_SOURCE,
      validations: [
        {
          expression: "u_combinada > 0",
          message: "u_c deve ser positivo",
        },
      ],
    } satisfies ProductDraftSource;

    const draft = buildDraftFromProduct(sourceWithValidations);
    const crit = requireDefined(
      draft.acceptanceCriteria[0],
      "acceptanceCriteria[0]",
    );
    expect(crit.severity).toBe("blocking");
  });
});

describe("REQ-P2D-005: no undefined-valued keys in returned draft", () => {
  it("REQ-P2D-005: force-indication draft has no undefined values (fingerprint stability)", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, {
      methodId: 1,
      version: 1,
    });
    expect(() => assertNoUndefined(draft)).not.toThrow();
  });

  it("REQ-P2D-005: top-level required fields are present", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, { methodId: 1 });
    expect(draft.id).toBeDefined();
    expect(draft.version).toBeDefined();
    expect(draft.status).toBeDefined();
    expect(draft.name).toBeDefined();
    expect(draft.inputs).toBeDefined();
    expect(draft.formulas).toBeDefined();
    expect(draft.measurementModels).toBeDefined();
    expect(draft.acceptanceCriteria).toBeDefined();
    expect(draft.previewScenarios).toBeDefined();
    expect(draft.metadata).toBeDefined();
  });

  it("REQ-P2D-005: optional unit is absent (not undefined) when formula has no unit", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    const veffFormula = requireDefined(
      draft.formulas.find((f) => f.key === "veff"),
      "veff formula",
    );
    expect(veffFormula).not.toHaveProperty("outputUnit");
  });

  it("REQ-P2D-005: variable binding inputs have no undefined metadata values", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    for (const input of draft.inputs.slice(1)) {
      expect(() => assertNoUndefined(input)).not.toThrow();
    }
  });

  it("REQ-P2D-005: no undefined in formula list items", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    for (const formula of draft.formulas) {
      expect(() => assertNoUndefined(formula)).not.toThrow();
    }
  });
});

describe("REQ-P2D-006: absent optional sections produce empty/omitted output", () => {
  it("REQ-P2D-006: missing 'validations' key does not throw and yields empty acceptanceCriteria", () => {
    const sourceWithoutValidations: ProductDraftSource = {
      name: "Minimal Force Method",
      dataFields: [],
      formulas: [],
      metadata: { validationStatus: "pending_revalidation" },
    };
    const draft = buildDraftFromProduct(sourceWithoutValidations);
    expect(draft.acceptanceCriteria).toEqual([]);
  });

  it("REQ-P2D-006: missing 'measurementModels' defaults to empty array in draft", () => {
    const sourceWithoutModels: ProductDraftSource = {
      name: "Minimal Force Method",
      dataFields: [],
      formulas: [],
      metadata: { validationStatus: "pending_revalidation" },
    };
    const draft = buildDraftFromProduct(sourceWithoutModels);
    expect(draft.measurementModels).toEqual([]);
  });

  it("REQ-P2D-006: missing 'description' does not produce undefined in draft", () => {
    const sourceWithoutDescription: ProductDraftSource = {
      name: "Force Method No Description",
      dataFields: [],
      formulas: [],
      metadata: { validationStatus: "pending_revalidation" },
    };
    const draft = buildDraftFromProduct(sourceWithoutDescription);
    expect(() => assertNoUndefined(draft)).not.toThrow();
  });

  it("REQ-P2D-006: missing 'assetTypeId' does not throw and assetTypeId is absent in draft", () => {
    const sourceWithoutAssetType: ProductDraftSource = {
      name: "Force Method No Asset",
      dataFields: [],
      formulas: [],
      metadata: { validationStatus: "pending_revalidation" },
    };
    const draft = buildDraftFromProduct(sourceWithoutAssetType);
    expect(() => assertNoUndefined(draft)).not.toThrow();
  });

  it("REQ-P2D-006: empty dataFields produces only environment variable bindings", () => {
    const minimalSource: ProductDraftSource = {
      name: "Empty Fields Method",
      dataFields: [],
      formulas: [],
      metadata: {},
    };
    const draft = buildDraftFromProduct(minimalSource);
    expect(draft.inputs).toHaveLength(3);
    const keys = draft.inputs.map((inp) => inp.key);
    expect(keys).toContain("env_temperature");
    expect(keys).toContain("env_humidity");
    expect(keys).toContain("env_pressure");
  });

  it("REQ-P2D-006: empty formulas produces empty formula list in draft", () => {
    const minimalSource: ProductDraftSource = {
      name: "Empty Formulas Method",
      dataFields: [],
      formulas: [],
      metadata: {},
    };
    const draft = buildDraftFromProduct(minimalSource);
    expect(draft.formulas).toEqual([]);
  });

  it("REQ-P2D-006: previewScenarios is always an empty array (never a missing key)", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    expect(Array.isArray(draft.previewScenarios)).toBe(true);
    expect(draft.previewScenarios).toHaveLength(0);
  });
});

describe("status mapping and draft identity", () => {
  it("no explicit status defaults to 'draft'", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    expect(draft.status).toBe("draft");
  });

  it("status not in persisted map falls through to 'draft' (default branch)", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, {
      status: "ready_for_review",
    });
    expect(draft.status).toBe("draft");
  });

  it("version defaults to 1 when not supplied", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    expect(draft.version).toBe(1);
  });

  it("explicit version is preserved", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, { version: 3 });
    expect(draft.version).toBe(3);
  });

  it("name is preserved verbatim", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    expect(draft.name).toBe(FORCE_SOURCE.name);
  });

  it("metadata is preserved in the draft", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE);
    const meta = toRecord(draft.metadata);
    expect(meta["validationStatus"]).toBe("pending_revalidation");
    expect(meta["source"]).toBe("method-templates:force-indication");
  });
});

describe("regression guard: column count locks field list (REQ-P2D-002)", () => {
  it("REQ-P2D-002: draft has exactly 9 table columns (matches forceColumns)", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, { methodId: 1 });
    const tableInput = getTableInput(draft, 0);
    expect(tableInput.columns).toHaveLength(9);
  });
});

describe("regression guard: formula count locks formula list (REQ-P2D-003)", () => {
  it("REQ-P2D-003: draft has exactly 10 formulas (matches forceFormulas)", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, { methodId: 1 });
    expect(draft.formulas).toHaveLength(10);
  });
});

describe("type-level guard: return satisfies MethodDraft shape", () => {
  it("REQ-P2D-002/003/004: draft inputs/formulas/criteria are arrays of correct shape", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, {
      methodId: 1,
    }) satisfies MethodDraft;
    for (const input of draft.inputs) {
      expect(typeof input.key).toBe("string");
      expect(typeof input.kind).toBe("string");
    }
    for (const formula of draft.formulas) {
      const rec = toRecord(formula);
      expect(typeof rec["key"]).toBe("string");
      expect(typeof rec["expression"]).toBe("string");
    }
    expect(Array.isArray(draft.acceptanceCriteria)).toBe(true);
  });
});

describe("variable binding generation for numeric table columns", () => {
  it("each numeric column emits mean/sample_stddev/count/min/max statistics", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, { methodId: 1 });
    const expectedVarBindingCount = 9 * 6 + 3;
    expect(draft.inputs).toHaveLength(1 + expectedVarBindingCount);
  });

  it("statistic binding keys follow the <tableKey>_<colKey>_<statistic> pattern", () => {
    const draft = buildDraftFromProduct(FORCE_SOURCE, { methodId: 1 });
    const keys = draft.inputs.map((inp) => inp.key);
    expect(keys).toContain("pontos_forca_valor_referencia_mean");
    expect(keys).toContain("pontos_forca_valor_referencia_sample_stddev");
    expect(keys).toContain("pontos_forca_valor_referencia_count");
    expect(keys).toContain("pontos_forca_valor_referencia_min");
    expect(keys).toContain("pontos_forca_valor_referencia_max");
  });
});
