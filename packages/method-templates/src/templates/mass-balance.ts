import type { MethodDraft } from "@calibra-facil/method-definition";
import type { MethodTemplateLanguage } from "@calibra-facil/schemas";

import { buildTemplateSourceDraft } from "../define-template";
import { localizeTemplateSource, translationFor } from "../localization";
import { massBalanceTranslations } from "../translations/mass-balance";
import type {
  BuildDraftArgs,
  TemplateLocalization,
  TemplateSource,
} from "../types";

const METHOD_NAME = "Calibração Rastreável de Balanças";
const BALANCE_ASSET_TYPE_SLUG = "balanca-digital";
const methodDescription =
  "Método de exemplo derivado da planilha de calibração rastreável de balanças de um laboratório piloto, contemplando indicação antes e após ajuste, repetibilidade, excentricidade, composição de pesos e orçamento de incerteza conforme a EURAMET cg-18 v4.0 e o DOQ-CGCRE-097: resolução no zero e na carga, repetibilidade, incerteza dos pesos (soma aritmética de U/k de cada peso, pesos correlacionados), deriva (soma aritmética), empuxo e excentricidade proporcional à carga. As condições ambientais são registradas pelo fluxo de execução e congeladas no job.";

function safeVeffExpression(
  combinedVarianceKey: string,
  repeatabilityVarianceKey: string,
): string {
  return `if_zero(${repeatabilityVarianceKey}, 1000000000, (${combinedVarianceKey} ^ 2) / ((${repeatabilityVarianceKey} ^ 2) / 2))`;
}

function safeCoverageFactorExpression(
  veffKey: string,
  repeatabilityVarianceKey: string,
): string {
  return `if_zero(${repeatabilityVarianceKey}, normal_coverage_factor, student_t_inverse_2t(1 - coverage_probability, ${veffKey}))`;
}

function repeatabilityVarianceExpression(phase: "antes" | "apos"): string {
  const mean = `media_indicacao_${phase}`;
  const squares = [1, 2, 3]
    .map(
      (reading) =>
        `(pontos_indicacao_${phase}_leitura_${reading} - ${mean}) ^ 2`,
    )
    .join(" + ");
  return `(${squares}) / 6`;
}

function eccentricityLimitExpression(phase: "antes" | "apos"): string {
  return `pontos_indicacao_carga_nominal * (max(excentricidade_${phase}) - min(excentricidade_${phase})) / (2 * carga_excentricidade)`;
}

function combinedVarianceExpression(phase: "antes" | "apos"): string {
  return [
    "(divisao_zero ^ 2) / 12",
    "(pontos_indicacao_divisao ^ 2) / 12",
    `var_repetibilidade_indicacao_${phase}`,
    "pontos_indicacao_incerteza_padrao_pesos ^ 2",
    "(pontos_indicacao_efeito_empuxo ^ 2) / 3",
    "(pontos_indicacao_deriva_pesos ^ 2) / 3",
    `(${eccentricityLimitExpression(phase)}) ^ 2 / 3`,
  ].join(" + ");
}

function eccentricityUncertainty(phase: "antes" | "apos", label: string) {
  return {
    outputKey: `u_excentricidade_${phase}`,
    label: `Incerteza por excentricidade ${label}`,
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: `(${eccentricityLimitExpression(phase)}) / sqrt(3)`,
    reporting: {
      includeInCertificate: true,
      role: "uncertainty_component",
      group: "uncertainty_budget",
    },
  };
}

function varianceFormulas(phase: "antes" | "apos", label: string) {
  return [
    {
      outputKey: `var_repetibilidade_indicacao_${phase}`,
      label: `Variância de repetibilidade da indicação ${label}`,
      unit: "g²",
      scope: rowScope("pontos_indicacao"),
      expression: repeatabilityVarianceExpression(phase),
      reporting: { role: "auxiliary", group: "raw_calculation" },
    },
    {
      outputKey: `var_combinada_${phase}`,
      label: `Variância combinada ${label}`,
      unit: "g²",
      scope: rowScope("pontos_indicacao"),
      expression: combinedVarianceExpression(phase),
      reporting: { role: "auxiliary", group: "raw_calculation" },
    },
  ];
}

const rowScope = (tableKey: string) => ({ kind: "table_row", tableKey });

const dataFields = [
  {
    key: "pontos_indicacao",
    tableRole: "calibration_points",
    pointColumn: "carga_nominal",
    type: "table",
    label: "Resultados de indicação",
    required: true,
    phaseBlockKey: "indication",
    phaseBlockLabel: "Indicação",
    weighingRangeResolver: {
      enabled: true,
      assetSpecKey: "weighingRanges",
      pointColumn: "carga_nominal",
      pointUnit: "g",
      targetColumns: {
        resolution: "divisao",
      },
    },
    columns: [
      {
        key: "carga_nominal",
        type: "number",
        unit: "g",
        label: "Carga nominal",
        quantityKind: "reference",
        includeInCertificate: false,
      },
      {
        key: "valor_padrao",
        type: "number",
        unit: "g",
        label: "Valor convencional",
      },
      {
        key: "composicao",
        type: "text",
        label: "Composição dos pesos",
        includeInCertificate: false,
        role: "mass_standard_composition",
        massComposition: {
          targetUnit: "g",
          optionSource: "composition_profiles",
          targetColumns: {
            certifiedValue: "valor_padrao",
            compositionLabel: "composicao",
            standardUncertainty: "incerteza_padrao_pesos",
            buoyancy: "efeito_empuxo",
            drift: "deriva_pesos",
          },
          uncertaintyMode: "standard_arithmetic",
          quantityMode: "profile_linear",
        },
      },
      {
        key: "divisao",
        type: "number",
        unit: "g",
        label: "Divisão usada",
        includeInCertificate: false,
      },
      {
        key: "incerteza_padrao_pesos",
        type: "number",
        unit: "g",
        label: "Soma das incertezas-padrão dos pesos (U/k de cada peso)",
        includeInCertificate: false,
      },
      {
        key: "efeito_empuxo",
        type: "number",
        unit: "g",
        label: "Efeito empuxo",
        includeInCertificate: false,
      },
      {
        key: "deriva_pesos",
        type: "number",
        unit: "g",
        label: "Deriva dos pesos",
        includeInCertificate: false,
      },
      {
        key: "antes_leitura_1",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 1",
        phase: "before",
      },
      {
        key: "antes_leitura_2",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 2",
        phase: "before",
      },
      {
        key: "antes_leitura_3",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 3",
        phase: "before",
      },
      {
        key: "apos_leitura_1",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 1",
        phase: "after",
      },
      {
        key: "apos_leitura_2",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 2",
        phase: "after",
      },
      {
        key: "apos_leitura_3",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 3",
        phase: "after",
      },
    ],
  },
  {
    key: "repetibilidade",
    tableRole: "repeatability",
    type: "table",
    label: "Repetibilidade",
    required: true,
    phaseBlockKey: "repeatability",
    phaseBlockLabel: "Repetibilidade",
    columns: [
      { key: "condicao", role: "condition", type: "text", label: "Condição" },
      {
        key: "leitura_1",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 1",
        phase: "before",
      },
      {
        key: "leitura_2",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 2",
        phase: "before",
      },
      {
        key: "leitura_3",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 3",
        phase: "before",
      },
      {
        key: "leitura_4",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 4",
        phase: "before",
      },
      {
        key: "leitura_5",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 5",
        phase: "before",
      },
      {
        key: "apos_leitura_1",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 1",
        phase: "after",
      },
      {
        key: "apos_leitura_2",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 2",
        phase: "after",
      },
      {
        key: "apos_leitura_3",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 3",
        phase: "after",
      },
      {
        key: "apos_leitura_4",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 4",
        phase: "after",
      },
      {
        key: "apos_leitura_5",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Leitura 5",
        phase: "after",
      },
    ],
  },
  {
    key: "excentricidade",
    tableRole: "eccentricity",
    type: "table",
    label: "Excentricidade",
    required: true,
    phaseBlockKey: "eccentricity",
    phaseBlockLabel: "Excentricidade",
    eccentricityIndicator: {
      enabled: true,
      variant: "circular_platform",
    },
    columns: [
      { key: "posicao", role: "position", type: "text", label: "Posição" },
      {
        key: "antes",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Antes do ajuste",
        phase: "before",
      },
      {
        key: "apos",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Após o ajuste",
        phase: "after",
      },
    ],
  },
  {
    key: "divisao_zero",
    type: "number",
    unit: "g",
    label: "Divisão no zero (d₀)",
    required: true,
  },
  {
    key: "carga_excentricidade",
    type: "number",
    unit: "g",
    label: "Carga do ensaio de excentricidade",
    required: true,
  },
  {
    key: "observacao",
    type: "text",
    label: "Observação",
    required: false,
  },
];

const formulas: Record<string, unknown>[] = [
  {
    outputKey: "media_indicacao_antes",
    label: "Média por ponto antes do ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression:
      "(pontos_indicacao_antes_leitura_1 + pontos_indicacao_antes_leitura_2 + pontos_indicacao_antes_leitura_3) / 3",
    reporting: {
      includeInCertificate: true,
      phase: "before",
      role: "mean_indication",
      group: "calibration_result",
    },
  },
  {
    outputKey: "erro_indicacao_antes",
    label: "Erro de indicação antes do ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "media_indicacao_antes - pontos_indicacao_valor_padrao",
    reporting: {
      includeInCertificate: true,
      phase: "before",
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "u_resolucao_zero",
    label: "Incerteza da resolução no zero",
    unit: "g",
    expression: "divisao_zero / sqrt(12)",
    reporting: {
      includeInCertificate: true,
      role: "uncertainty_component",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "u_resolucao",
    label: "Incerteza da resolução na carga",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "pontos_indicacao_divisao / sqrt(12)",
    reporting: {
      includeInCertificate: true,
      role: "uncertainty_component",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "u_repetibilidade_indicacao_antes",
    label: "Incerteza por repetibilidade antes do ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression:
      "std([pontos_indicacao_antes_leitura_1, pontos_indicacao_antes_leitura_2, pontos_indicacao_antes_leitura_3], 1) / sqrt(3)",
    reporting: {
      includeInCertificate: true,
      role: "uncertainty_component",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "u_incerteza_pesos",
    label: "Incerteza dos pesos padrão",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "pontos_indicacao_incerteza_padrao_pesos",
    reporting: {
      includeInCertificate: true,
      role: "uncertainty_component",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "u_empuxo",
    label: "Incerteza por efeito de empuxo",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "pontos_indicacao_efeito_empuxo / sqrt(3)",
    reporting: {
      includeInCertificate: true,
      role: "uncertainty_component",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "u_deriva",
    label: "Incerteza por deriva dos pesos",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "pontos_indicacao_deriva_pesos / sqrt(3)",
    reporting: {
      includeInCertificate: true,
      role: "uncertainty_component",
      group: "uncertainty_budget",
    },
  },
  eccentricityUncertainty("antes", "antes do ajuste"),
  ...varianceFormulas("antes", "antes do ajuste"),
  {
    outputKey: "u_combinada_antes",
    label: "Incerteza combinada antes do ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "sqrt(var_combinada_antes)",
    reporting: {
      includeInCertificate: true,
      phase: "before",
      role: "combined_standard_uncertainty",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "veff_antes",
    label: "Graus de liberdade efetivos antes do ajuste",
    scope: rowScope("pontos_indicacao"),
    expression: safeVeffExpression(
      "var_combinada_antes",
      "var_repetibilidade_indicacao_antes",
    ),
    reporting: {
      includeInCertificate: true,
      phase: "before",
      role: "effective_degrees_of_freedom",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "fator_k_antes",
    label: "Fator de abrangência antes do ajuste",
    scope: rowScope("pontos_indicacao"),
    expression: safeCoverageFactorExpression(
      "veff_antes",
      "var_repetibilidade_indicacao_antes",
    ),
    reporting: {
      includeInCertificate: true,
      phase: "before",
      role: "coverage_factor",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "incerteza_expandida_antes",
    label: "Incerteza expandida antes do ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "fator_k_antes * u_combinada_antes",
    reporting: {
      includeInCertificate: true,
      phase: "before",
      role: "expanded_uncertainty",
      group: "calibration_result",
    },
  },
  {
    outputKey: "media_indicacao_apos",
    label: "Média por ponto após o ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression:
      "(pontos_indicacao_apos_leitura_1 + pontos_indicacao_apos_leitura_2 + pontos_indicacao_apos_leitura_3) / 3",
    reporting: {
      includeInCertificate: true,
      phase: "after",
      role: "mean_indication",
      group: "calibration_result",
    },
  },
  {
    outputKey: "erro_indicacao_apos",
    label: "Erro de indicação após o ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "media_indicacao_apos - pontos_indicacao_valor_padrao",
    reporting: {
      includeInCertificate: true,
      phase: "after",
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "u_repetibilidade_indicacao_apos",
    label: "Incerteza por repetibilidade após o ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression:
      "std([pontos_indicacao_apos_leitura_1, pontos_indicacao_apos_leitura_2, pontos_indicacao_apos_leitura_3], 1) / sqrt(3)",
    reporting: {
      includeInCertificate: true,
      role: "uncertainty_component",
      group: "uncertainty_budget",
    },
  },
  eccentricityUncertainty("apos", "após o ajuste"),
  ...varianceFormulas("apos", "após o ajuste"),
  {
    outputKey: "u_combinada_apos",
    label: "Incerteza combinada após o ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "sqrt(var_combinada_apos)",
    reporting: {
      includeInCertificate: true,
      phase: "after",
      role: "combined_standard_uncertainty",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "veff_apos",
    label: "Graus de liberdade efetivos após o ajuste",
    scope: rowScope("pontos_indicacao"),
    expression: safeVeffExpression(
      "var_combinada_apos",
      "var_repetibilidade_indicacao_apos",
    ),
    reporting: {
      includeInCertificate: true,
      phase: "after",
      role: "effective_degrees_of_freedom",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "fator_k_apos",
    label: "Fator de abrangência após o ajuste",
    scope: rowScope("pontos_indicacao"),
    expression: safeCoverageFactorExpression(
      "veff_apos",
      "var_repetibilidade_indicacao_apos",
    ),
    reporting: {
      includeInCertificate: true,
      phase: "after",
      role: "coverage_factor",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "incerteza_expandida_apos",
    label: "Incerteza expandida após o ajuste",
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: "fator_k_apos * u_combinada_apos",
    reporting: {
      includeInCertificate: true,
      phase: "after",
      role: "expanded_uncertainty",
      group: "calibration_result",
    },
  },
  {
    outputKey: "repetibilidade_desvio",
    label: "Repetibilidade por condição",
    unit: "g",
    scope: rowScope("repetibilidade"),
    expression:
      "std([repetibilidade_leitura_1, repetibilidade_leitura_2, repetibilidade_leitura_3, repetibilidade_leitura_4, repetibilidade_leitura_5], 1)",
    reporting: {
      includeInCertificate: true,
      phase: "before",
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "maior_repetibilidade",
    label: "Maior repetibilidade",
    unit: "g",
    expression: "max(repetibilidade_desvio)",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "repetibilidade_desvio_apos",
    label: "Repetibilidade após ajuste por condição",
    unit: "g",
    scope: rowScope("repetibilidade"),
    expression:
      "std([repetibilidade_apos_leitura_1, repetibilidade_apos_leitura_2, repetibilidade_apos_leitura_3, repetibilidade_apos_leitura_4, repetibilidade_apos_leitura_5], 1)",
    reporting: {
      includeInCertificate: false,
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "desvio_excentricidade_antes",
    label: "Desvio de excentricidade antes do ajuste",
    unit: "g",
    scope: rowScope("excentricidade"),
    expression: "excentricidade_antes - mean(excentricidade_antes)",
    reporting: {
      includeInCertificate: true,
      phase: "before",
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "desvio_excentricidade_antes_abs",
    label: "Desvio absoluto de excentricidade antes do ajuste",
    unit: "g",
    scope: rowScope("excentricidade"),
    expression: "abs(desvio_excentricidade_antes)",
    reporting: {
      includeInCertificate: false,
      role: "auxiliary",
      group: "calibration_result",
    },
  },
  {
    outputKey: "desvio_excentricidade_apos_abs",
    label: "Desvio absoluto de excentricidade após o ajuste",
    unit: "g",
    scope: rowScope("excentricidade"),
    expression: "abs(desvio_excentricidade_apos)",
    reporting: {
      includeInCertificate: false,
      role: "auxiliary",
      group: "calibration_result",
    },
  },
  {
    outputKey: "maior_desvio_excentricidade_antes",
    label: "Maior desvio de excentricidade antes do ajuste",
    unit: "g",
    expression: "max(desvio_excentricidade_antes_abs)",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "desvio_excentricidade_apos",
    label: "Desvio de excentricidade após o ajuste",
    unit: "g",
    scope: rowScope("excentricidade"),
    expression: "excentricidade_apos - mean(excentricidade_apos)",
    reporting: {
      includeInCertificate: true,
      phase: "after",
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "maior_desvio_excentricidade_apos",
    label: "Maior desvio de excentricidade após o ajuste",
    unit: "g",
    expression: "max(desvio_excentricidade_apos_abs)",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  },
];

type PhaseMetadata = { phaseBlock: string; phase: string };
const phaseFormulaMetadata = new Map<string, PhaseMetadata>([
  ...[
    "media_indicacao_antes",
    "erro_indicacao_antes",
    "u_repetibilidade_indicacao_antes",
    "var_repetibilidade_indicacao_antes",
    "var_combinada_antes",
    "u_combinada_antes",
    "veff_antes",
    "fator_k_antes",
    "incerteza_expandida_antes",
  ].map((key): [string, PhaseMetadata] => [
    key,
    { phaseBlock: "indication", phase: "before" },
  ]),
  ...[
    "media_indicacao_apos",
    "erro_indicacao_apos",
    "u_repetibilidade_indicacao_apos",
    "var_repetibilidade_indicacao_apos",
    "var_combinada_apos",
    "u_combinada_apos",
    "veff_apos",
    "fator_k_apos",
    "incerteza_expandida_apos",
  ].map((key): [string, PhaseMetadata] => [
    key,
    { phaseBlock: "indication", phase: "after" },
  ]),
  ...["repetibilidade_desvio", "maior_repetibilidade"].map(
    (key): [string, PhaseMetadata] => [
      key,
      { phaseBlock: "repeatability", phase: "before" },
    ],
  ),
  ...["repetibilidade_desvio_apos"].map((key): [string, PhaseMetadata] => [
    key,
    { phaseBlock: "repeatability", phase: "after" },
  ]),
  ...[
    "desvio_excentricidade_antes",
    "desvio_excentricidade_antes_abs",
    "maior_desvio_excentricidade_antes",
  ].map((key): [string, PhaseMetadata] => [
    key,
    { phaseBlock: "eccentricity", phase: "before" },
  ]),
  ...[
    "desvio_excentricidade_apos",
    "desvio_excentricidade_apos_abs",
    "maior_desvio_excentricidade_apos",
  ].map((key): [string, PhaseMetadata] => [
    key,
    { phaseBlock: "eccentricity", phase: "after" },
  ]),
]);

for (const formula of formulas) {
  const key = formula.outputKey;
  if (typeof key !== "string") continue;
  const metadata = phaseFormulaMetadata.get(key);
  if (metadata) {
    formula.metadata = metadata;
  }
}

const source: TemplateSource = {
  name: METHOD_NAME,
  description: methodDescription,
  dataFields,
  formulas,
  coverage: { kind: "probability", probability: "0.9545" },
};

export const localization: TemplateLocalization = {
  source,
  translations: massBalanceTranslations,
};

export function buildDraft(
  args: BuildDraftArgs & { language?: MethodTemplateLanguage } = {},
): MethodDraft {
  const { language = "pt-BR", ...draftArgs } = args;
  return buildTemplateSourceDraft(
    localizeTemplateSource(
      source,
      translationFor(massBalanceTranslations, language),
    ),
    BALANCE_ASSET_TYPE_SLUG,
    "example-lab-balance-method",
    draftArgs,
  );
}
