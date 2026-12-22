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
  "Método de exemplo derivado da planilha de calibração rastreável de balanças de um laboratório piloto, contemplando indicação antes e após ajuste, repetibilidade, excentricidade, composição de pesos e orçamento de incerteza conforme a EURAMET cg-18 v4.0 e o DOQ-CGCRE-097: resolução no zero e na carga, repetibilidade, incerteza dos pesos (soma aritmética de U/k de cada peso, pesos correlacionados), deriva (soma aritmética), empuxo e excentricidade proporcional à carga. As condições ambientais são registradas pelo fluxo de execução e congeladas no job. O fator de abrangência é tomado nos graus de liberdade efetivos truncados para o inteiro inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem (o método foi escrito para laboratórios acreditados sob as regras da EA ou da Cgcre); quando uma contribuição retangular domina e o fator dessa distribuição cobre a probabilidade declarada a menos de 0,5 ponto percentual, é esse fator. A repetibilidade de cada ponto vem do ensaio de repetibilidade. O empuxo entra como retangular de semiamplitude dada (a forma das equações de empuxo da cg-18), e não como incerteza-padrão normal como no template de instrumento de pesagem: quando ele domina e as demais contribuições somam no máximo 0,114 dele, k é 1,65 em vez de cerca de 2,00, e U fica cerca de 17 % menor (no exemplo de 150 g da cg-18: 0,00221 g contra 0,00267 g).";

function eccentricityLimitExpression(phase: "antes" | "apos"): string {
  return `media_indicacao_${phase} * maior_desvio_excentricidade_${phase} / (2 * carga_excentricidade)`;
}

function eccentricityLimit(phase: "antes" | "apos", label: string) {
  return {
    outputKey: `limite_excentricidade_${phase}`,
    label: `Semiamplitude da excentricidade ${label}`,
    unit: "g",
    scope: rowScope("pontos_indicacao"),
    expression: eccentricityLimitExpression(phase),
    reporting: { role: "auxiliary", group: "raw_calculation" },
  };
}

const fromIndication = (columnKey: string) => ({
  kind: "table_column",
  tableKey: "pontos_indicacao",
  columnKey,
});

const atZero = () => ({ kind: "constant", value: 0 });

function indicationModel(phase: "antes" | "apos") {
  const before = phase === "antes";
  return {
    key: `erro_indicacao_${phase}`,
    label: before
      ? "Erro de indicação antes do ajuste"
      : "Erro de indicação após o ajuste",
    scope: rowScope("pontos_indicacao"),
    measurand: "E",
    expression: "I - m_c + dI_dig0 + dI_digL + dI_rep + dI_ecc + dm_B + dm_D",
    outputUnit: "g",
    coverageProbability: "0.9545",
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      phase: before ? "before" : "after",
    },
    metadata: {
      phaseBlock: "indication",
      phase: before ? "before" : "after",
    },
    quantities: [
      {
        symbol: "I",
        label: "Média das três leituras do ponto",
        unit: "g",
        source: { kind: "formula", key: `media_indicacao_${phase}` },
        uncertainty: { kind: "standard", standardUncertainty: 0 },
      },
      {
        symbol: "m_c",
        label: "Valor convencional dos pesos",
        unit: "g",
        source: fromIndication("valor_padrao"),
        uncertainty: {
          kind: "standard",
          standardUncertainty: "pontos_indicacao_incerteza_padrao_pesos",
        },
      },
      {
        symbol: "dI_dig0",
        label: "Arredondamento no zero",
        unit: "g",
        source: atZero(),
        uncertainty: { kind: "rectangular", halfWidth: "divisao_zero / 2" },
      },
      {
        symbol: "dI_digL",
        label: "Arredondamento na carga",
        unit: "g",
        source: atZero(),
        uncertainty: {
          kind: "rectangular",
          halfWidth:
            "if_zero(pontos_indicacao_valor_padrao, 0, pontos_indicacao_divisao / 2)",
        },
      },
      {
        symbol: "dI_rep",
        label: "Repetibilidade da média de três leituras",
        unit: "g",
        source: atZero(),
        uncertainty: {
          kind: "typeA",
          variance: before
            ? "maior_variancia_repetibilidade"
            : "maior_variancia_repetibilidade_apos",
          averagedReadings: 3,
        },
        degreesOfFreedom: 4,
      },
      {
        symbol: "dI_ecc",
        label: "Excentricidade",
        unit: "g",
        source: atZero(),
        uncertainty: {
          kind: "rectangular",
          halfWidth: `limite_excentricidade_${phase}`,
        },
      },
      {
        symbol: "dm_B",
        label: "Empuxo do ar",
        unit: "g",
        source: atZero(),
        uncertainty: {
          kind: "rectangular",
          halfWidth: "pontos_indicacao_efeito_empuxo",
        },
      },
      {
        symbol: "dm_D",
        label: "Deriva dos pesos",
        unit: "g",
        source: atZero(),
        uncertainty: {
          kind: "rectangular",
          halfWidth: "pontos_indicacao_deriva_pesos",
        },
      },
    ],
  };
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
          referenceBasis: "certificate",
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
        label: "Limite de deriva dos pesos (D)",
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
    label: "Excentricidade (primeira linha: a carga no centro)",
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
        required: true,
      },
      {
        key: "apos",
        role: "reading",
        type: "number",
        unit: "g",
        label: "Após o ajuste",
        phase: "after",
        required: true,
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
    label: "Diferença à indicação no centro antes do ajuste (ΔI_ecc)",
    unit: "g",
    scope: rowScope("excentricidade"),
    expression: "excentricidade_antes - first(excentricidade_antes)",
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
    label: "Diferença à indicação no centro após o ajuste (ΔI_ecc)",
    unit: "g",
    scope: rowScope("excentricidade"),
    expression: "excentricidade_apos - first(excentricidade_apos)",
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
  {
    outputKey: "maior_repetibilidade_apos",
    label: "Maior repetibilidade após o ajuste",
    unit: "g",
    expression: "max(repetibilidade_desvio_apos)",
    reporting: {
      includeInCertificate: false,
      role: "auxiliary",
      group: "calibration_result",
    },
  },
  {
    outputKey: "repetibilidade_media",
    label: "Média do ensaio de repetibilidade por condição",
    unit: "g",
    scope: rowScope("repetibilidade"),
    expression:
      "(repetibilidade_leitura_1 + repetibilidade_leitura_2 + repetibilidade_leitura_3 + repetibilidade_leitura_4 + repetibilidade_leitura_5) / 5",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "repetibilidade_variancia",
    label: "Variância de uma leitura por condição (s²)",
    unit: "g²",
    scope: rowScope("repetibilidade"),
    expression:
      "((repetibilidade_leitura_1 - repetibilidade_media) ^ 2 + (repetibilidade_leitura_2 - repetibilidade_media) ^ 2 + (repetibilidade_leitura_3 - repetibilidade_media) ^ 2 + (repetibilidade_leitura_4 - repetibilidade_media) ^ 2 + (repetibilidade_leitura_5 - repetibilidade_media) ^ 2) / 4",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "maior_variancia_repetibilidade",
    label: "Maior variância de uma leitura (s²)",
    unit: "g²",
    expression: "max(repetibilidade_variancia)",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "repetibilidade_media_apos",
    label: "Média do ensaio de repetibilidade após o ajuste por condição",
    unit: "g",
    scope: rowScope("repetibilidade"),
    expression:
      "(repetibilidade_apos_leitura_1 + repetibilidade_apos_leitura_2 + repetibilidade_apos_leitura_3 + repetibilidade_apos_leitura_4 + repetibilidade_apos_leitura_5) / 5",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "repetibilidade_variancia_apos",
    label: "Variância de uma leitura após o ajuste por condição (s²)",
    unit: "g²",
    scope: rowScope("repetibilidade"),
    expression:
      "((repetibilidade_apos_leitura_1 - repetibilidade_media_apos) ^ 2 + (repetibilidade_apos_leitura_2 - repetibilidade_media_apos) ^ 2 + (repetibilidade_apos_leitura_3 - repetibilidade_media_apos) ^ 2 + (repetibilidade_apos_leitura_4 - repetibilidade_media_apos) ^ 2 + (repetibilidade_apos_leitura_5 - repetibilidade_media_apos) ^ 2) / 4",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "maior_variancia_repetibilidade_apos",
    label: "Maior variância de uma leitura após o ajuste (s²)",
    unit: "g²",
    expression: "max(repetibilidade_variancia_apos)",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  eccentricityLimit("antes", "antes do ajuste"),
  eccentricityLimit("apos", "após o ajuste"),
];

type PhaseMetadata = { phaseBlock: string; phase: string };
const phaseFormulaMetadata = new Map<string, PhaseMetadata>([
  ...["media_indicacao_antes", "limite_excentricidade_antes"].map(
    (key): [string, PhaseMetadata] => [
      key,
      { phaseBlock: "indication", phase: "before" },
    ],
  ),
  ...["media_indicacao_apos", "limite_excentricidade_apos"].map(
    (key): [string, PhaseMetadata] => [
      key,
      { phaseBlock: "indication", phase: "after" },
    ],
  ),
  ...[
    "repetibilidade_desvio",
    "maior_repetibilidade",
    "repetibilidade_media",
    "repetibilidade_variancia",
    "maior_variancia_repetibilidade",
  ].map((key): [string, PhaseMetadata] => [
    key,
    { phaseBlock: "repeatability", phase: "before" },
  ]),
  ...[
    "repetibilidade_desvio_apos",
    "maior_repetibilidade_apos",
    "repetibilidade_media_apos",
    "repetibilidade_variancia_apos",
    "maior_variancia_repetibilidade_apos",
  ].map((key): [string, PhaseMetadata] => [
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
  measurementModels: [indicationModel("antes"), indicationModel("apos")],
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
