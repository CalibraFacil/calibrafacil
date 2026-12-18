import type {
  MethodDraft,
  MethodPreviewScenario,
} from "@calibra-facil/method-definition";
import {
  MethodCertificateContentSchema,
  MethodFormulaSchema,
  MethodInputFieldSchema,
  MethodMeasurementModelSchema,
} from "@calibra-facil/schemas";

import { buildDraftFromProduct } from "../product-to-draft";
import type {
  BuildDraftArgs,
  MetrologyGovernance,
  TemplateModule,
  TemplateProductDefinition,
} from "../types";

const METHOD_NAME = "Calibração de Termohigrômetro (UR) por Erro de Indicação";
const HYGROMETER_ASSET_TYPE_SLUG = "termohigrometro";
const methodDescription =
  "Calibração de termohigrômetros em umidade relativa por comparação contra uma referência de ponto de orvalho. A UR de referência é calculada por UR = 100·e_w(t_d)/e_w(t) com a fórmula de Magnus (WMO CIMO Anexo 4.B, sobre água, válida de −45 a 60 °C); o erro de indicação é E = UR indicada − UR de referência. A incerteza-padrão combinada é propagada pelo motor GUM pelos termos exp() (EA-4/02) e inclui um termo de aproximação da própria fórmula de Magnus (limite de desvio retangular). O fator de abrangência é k = 2: como todas as entradas são do Tipo B, ν_eff = ∞ (EA-4/02 Apêndice E) e a Tabela E.1 dá k = 2,00. Rascunho pendente de revisão metrológica.";

const ROW_SCOPE = { kind: "table_row", tableKey: "pontos_umidade" } as const;

const e_w = (tempSymbol: string) =>
  `6.112 * exp(17.62 * ${tempSymbol} / (243.12 + ${tempSymbol}))`;

const humidityColumns = [
  {
    key: "temperatura",
    label: "Temperatura do ar (t)",
    type: "number",
    unit: "°C",
    quantityKind: "environment",
  },
  {
    key: "ponto_orvalho",
    label: "Ponto de orvalho de referência (t_d)",
    type: "number",
    unit: "°C",
    quantityKind: "reference",
  },
  {
    key: "leitura_ur",
    label: "Umidade relativa indicada",
    type: "number",
    unit: "%RH",
    quantityKind: "indication",
  },
];

const dataFields = [
  {
    key: "pontos_umidade",
    pointColumn: "ponto_orvalho",
    label: "Pontos de calibração de umidade",
    type: "table",
    required: true,
    columns: humidityColumns,
  },
];

const formulas = [
  {
    outputKey: "es_t",
    label: "Pressão de saturação à temperatura do ar (e_w(t))",
    expression: e_w("temperatura"),
    scope: ROW_SCOPE,
    unit: "hPa",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "es_td",
    label: "Pressão de vapor no ponto de orvalho (e_w(t_d))",
    expression: e_w("ponto_orvalho"),
    scope: ROW_SCOPE,
    unit: "hPa",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "ur_referencia",
    label: "UR de referência",
    expression: "100 * es_td / es_t",
    scope: ROW_SCOPE,
    unit: "%RH",
    reporting: {
      includeInCertificate: true,
      role: "reference_value",
      group: "calibration_result",
    },
  },
];

const MAGNUS_APPROX_HALF_WIDTH = "0.00597";

const measurementModels = [
  {
    key: "erro_ur",
    label: "Erro de indicação de UR (E)",
    scope: ROW_SCOPE,
    measurand: "E",
    expression: `leitura_ur - c_aprox * 100 * (${e_w("ponto_orvalho")}) / (${e_w("temperatura")})`,
    outputUnit: "%RH",
    coverageFactor: 2,
    reporting: { includeInCertificate: true, role: "primary_result" },
    quantities: [
      {
        symbol: "leitura_ur",
        source: {
          kind: "table_column",
          tableKey: "pontos_umidade",
          columnKey: "leitura_ur",
        },
        unit: "%RH",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.2,
        },
      },
      {
        symbol: "temperatura",
        source: {
          kind: "table_column",
          tableKey: "pontos_umidade",
          columnKey: "temperatura",
        },
        unit: "°C",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.1,
        },
      },
      {
        symbol: "ponto_orvalho",
        source: {
          kind: "table_column",
          tableKey: "pontos_umidade",
          columnKey: "ponto_orvalho",
        },
        unit: "°C",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.2,
        },
      },
      {
        symbol: "c_aprox",
        unit: "1",
        source: { kind: "constant", value: 1 },
        uncertainty: {
          kind: "rectangular",
          halfWidth: MAGNUS_APPROX_HALF_WIDTH,
        },
      },
    ],
  },
];

const certificateContent = {
  procedureCode: "—",
  referenceStandards: ["WMO No. 8 (CIMO Guide) Anexo 4.B", "EA-4/02 M:2022"],
  certifiedValuesDisplay: "hidden",
  uncertaintyBudgetDisplay: "full",
  sections: [
    {
      kind: "paragraphs",
      title: "MÉTODO",
      paragraphs: [
        "A UR de referência é calculada a partir do ponto de orvalho e da temperatura do ar pela fórmula de Magnus (WMO CIMO Anexo 4.B): UR = 100·e_w(t_d)/e_w(t), com e_w(T) = 6,112·exp(17,62·T/(243,12+T)) hPa. O erro de indicação é E = UR indicada − UR de referência. A fórmula sobre água é válida de −45 a 60 °C (WMO Anexo 4.B); abaixo de 0 °C aplica-se o conjunto sobre gelo, fora do escopo deste método.",
      ],
    },
    {
      kind: "definition_list",
      title: "CONVENÇÕES",
      items: [
        {
          term: "e_w",
          definition:
            "Pressão de saturação de vapor sobre água (Magnus, WMO Anexo 4.B, válida de −45 a 60 °C).",
        },
        { term: "t_d", definition: "Ponto de orvalho de referência." },
        {
          term: "E",
          definition: "Erro de indicação de UR (indicada − referência).",
        },
        { term: "U", definition: "Incerteza expandida (U = k·u_c, k = 2)." },
        {
          term: "k",
          definition:
            "Fator de abrangência igual a 2 (todas as entradas são do Tipo B, ν_eff = ∞; EA-4/02 §5.1, Apêndice E, Tabela E.1).",
        },
      ],
    },
    {
      kind: "paragraphs",
      title: "INCERTEZA DE MEDIÇÃO",
      paragraphs: [
        "A incerteza-padrão combinada é propagada conforme a EA-4/02 a partir das incertezas de entrada (UR indicada, temperatura, ponto de orvalho) através dos termos exp() da fórmula de Magnus, somada à incerteza de aproximação da própria fórmula (limite de desvio modelado como distribuição retangular).",
        "A incerteza expandida é U = k·u_c com k = 2. Como todas as grandezas de entrada são do Tipo B, os graus de liberdade efetivos são infinitos (EA-4/02 Apêndice E) e a Tabela E.1 fornece k = 2,00, condição compatível com a §5.1 (distribuição normal e incerteza confiável).",
      ],
    },
    {
      kind: "bullets",
      items: [
        "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração.",
        "Este certificado não tem valor para fins de metrologia legal.",
      ],
    },
  ],
};

const humidityProductDefinition: TemplateProductDefinition = {
  assetTypeSlug: HYGROMETER_ASSET_TYPE_SLUG,
  name: METHOD_NAME,
  description: methodDescription,
  dataFields: MethodInputFieldSchema.array().parse(dataFields),
  variableBindings: [],
  formulas: MethodFormulaSchema.array().parse(formulas),
  measurementModels:
    MethodMeasurementModelSchema.array().parse(measurementModels),
  coverage: null,
  validations: [],
  uncertaintyParams: [],
  certificateContent: MethodCertificateContentSchema.parse(certificateContent),
};

function buildDraft(args: BuildDraftArgs = {}): MethodDraft {
  return buildDraftFromProduct(
    {
      name: METHOD_NAME,
      description: methodDescription,
      assetTypeId: HYGROMETER_ASSET_TYPE_SLUG,
      dataFields,
      formulas,
      measurementModels,
      validations: [],
      metadata: {
        validationStatus: "pending_revalidation",
        source: "method-templates:humidity-magnus",
      },
    },
    args,
  );
}

const previewScenarios: readonly MethodPreviewScenario[] = [
  {
    key: "ponto_23C_orvalho12C",
    label:
      "Ponto: ar 23 °C, orvalho 12 °C, indicado 50,5 %RH (em domínio, −45…60 °C)",
    inputs: {
      pontos_umidade: [
        { temperatura: 23, ponto_orvalho: 12, leitura_ur: 50.5 },
      ],
    },
    expected: {
      formulas: {
        ur_referencia: [49.95436074109317],
      },
      measurementModels: {
        erro_ur: {
          estimate: ["0.5456392589068289"],
          standardUncertainty: [0.770290122291377],
          expandedUncertainty: [1.540580244582754],
          coverageFactor: ["2"],
          effectiveDegreesOfFreedom: ["Infinity"],
        },
      },
    },
  },
  {
    key: "envelope_90C",
    label:
      "Envelope (FORA DO DOMÍNIO −45…60 °C): ar 90 °C, orvalho 85 °C — só teste numérico do motor",
    inputs: {
      pontos_umidade: [{ temperatura: 90, ponto_orvalho: 85, leitura_ur: 75 }],
    },
  },
];

const governance: MetrologyGovernance = {
  summary:
    "Calibração de termohigrômetro (umidade relativa) por erro de indicação contra referência de ponto de orvalho, pela fórmula de Magnus de pressão de vapor de saturação (válida de −45 a 60 °C sobre água). A incerteza-padrão é propagada pelos termos exp() do motor GUM (sem coeficientes de sensibilidade derivados à mão) e inclui um termo de aproximação da própria fórmula. O fator k = 2 é DECIDIDO: todas as entradas são do Tipo B, logo ν_eff = ∞ e a Tabela E.1 da EA-4/02 dá k = 2,00. RASCUNHO pendente de revisão metrológica.",
  measurand:
    "E = UR indicada − UR de referência; UR_ref = 100·e_w(t_d)/e_w(t) por Magnus (WMO CIMO Anexo 4.B, sobre água, −45 a 60 °C)",
  model: "gum_measurement_model",
  sources: [
    {
      title: "WMO No. 8 (Guia CIMO)",
      edition: "ed. 2018 (Vol. I)",
      section:
        "Anexo 4.B — pressão de saturação sobre água e_w(t) = 6.112·exp(17.62·t/(243.12 + t)) hPa, válida de −45 a 60 °C; RH = 100·e'_w(p,t_d)/e'_w(p,t)",
      url: "https://library.wmo.int/records/item/41650",
    },
    {
      title: "WMO No. 8 (Guia CIMO) — página do programa",
      edition: "OMM/CIMO",
      section: "página oficial do guia (acesso aos volumes/capítulos)",
      url: "https://community.wmo.int/en/activity-areas/imop/wmo-no_8",
    },
    {
      title: "Alduchov & Eskridge (1996), J. Appl. Meteor. 35:601",
      edition: "Tabela III (conjunto SA90)",
      section:
        "erro relativo máximo de 0,597 % do conjunto 6.112/17.62/243.12 sobre água (−40 a 50 °C) — fonte do termo de aproximação, NÃO da WMO",
      url: "https://www.osti.gov/biblio/548871",
    },
    {
      title: "EA-4/02",
      edition: "M:2022",
      section:
        "k=2 para distribuição normal e confiável + Apêndice E (Tipo B ⇒ ν=∞) + Tabela E.1 (ν=∞ ⇒ k=2,00)",
      url: "https://www.enac.es/documents/7020/635abf3f-262a-4b3b-952f-10336cdfae9e",
    },
  ],
  conformanceNotes: [
    {
      ref: "WMO No. 8 Anexo 4.B",
      note: "Modelo: UR_ref = 100·e_w(t_d)/e_w(t) (pressão de vapor real no ponto de orvalho de referência t_d sobre a saturação à temperatura do ar t); E = UR_ind − UR_ref. O multiplicador 6,112 hPa e o fator de intensificação f(p) se cancelam na razão.",
    },
    {
      ref: "WMO No. 8 Anexo 4.B",
      note: "Domínio de validade: a fórmula sobre água vale de −45 a 60 °C (fase pura). Abaixo de 0 °C há um conjunto distinto sobre gelo (6,112·exp(22,46·t/(272,62 + t)), de −65 a 0 °C), não modelado aqui.",
    },
    {
      ref: "Alduchov & Eskridge (1996) Tabela III",
      note: "O conjunto 6,112/17,62/243,12 é o de Sonntag-1990 (SA90); seu erro relativo máximo é 0,597 % sobre −40 a 50 °C (pior caso perto de −35 °C). É um LIMITE de desvio, modelado como meia-largura retangular a = 0,597 % ⇒ u = a/√3 (ν = ∞) sobre a UR de referência. Esse número NÃO consta do anexo da WMO.",
    },
    {
      ref: "EA-4/02 M:2022 Apêndice E + Tabela E.1",
      note: "Fator de abrangência DECIDIDO: como nenhuma entrada é do Tipo A com poucas observações, a EA-4/02 considera a estimativa suficientemente confiável; sendo todas do Tipo B, ν_eff = ∞ (Apêndice E) e a Tabela E.1 dá k = 2,00, compatível com o k = 2 que a EA-4/02 admite para distribuição normal e confiável. Por isso k é fixado em 2 no modelo.",
    },
    {
      ref: "EA-4/02 M:2022",
      note: "A incerteza-padrão é propagada das entradas (UR indicada, temperatura, ponto de orvalho) pelos termos exp() da fórmula de Magnus, somada ao termo de aproximação; a expandida é U = k·u_c (sensibilidades simbólicas, sem coeficientes derivados à mão).",
    },
  ],
  verificarItems: [
    {
      ref: "Alduchov & Eskridge (1996) Tabela III",
      item: "VALOR a confirmar: a meia-largura do termo de aproximação de Magnus (c_aprox). Padrão 0,597 % (limite máximo de −40 a 50 °C, conjunto SA90), retangular ⇒ u = a/√3, ν = ∞. Em pontos de uso típicos o desvio é menor que esse pior caso — o metrologista pode justificar um valor menor. Atribuído a Alduchov & Eskridge, NÃO à WMO.",
      severity: "action",
      fieldKeys: ["c_aprox"],
    },
    {
      ref: "WMO No. 8 Anexo 4.B",
      item: "Os coeficientes de Magnus (6,112 hPa, 17,62, 243,12 °C) conferem EXATAMENTE com o conjunto sobre água do Anexo 4.B — não devem ser alterados.",
      severity: "info",
    },
    {
      ref: "WMO No. 8 Anexo 4.B",
      item: "Domínio de validade: este método cobre apenas a fase sobre água, de −45 a 60 °C. Abaixo de 0 °C usa-se o conjunto sobre gelo (fora do escopo). Mantenha os pontos de calibração dentro de −45 a 60 °C.",
      severity: "action",
      fieldKeys: ["temperatura", "ponto_orvalho"],
    },
    {
      item: "As incertezas-padrão de entrada são valores representativos provisórios (defina-as a partir dos certificados do espelho de ponto de orvalho / termômetro / resolução do equipamento).",
      severity: "action",
      fieldKeys: ["leitura_ur", "temperatura", "ponto_orvalho"],
    },
    {
      ref: "EA-4/02 M:2022 Apêndice E",
      item: "k = 2 é decidido (todas as entradas Tipo B ⇒ ν_eff = ∞ ⇒ Tabela E.1 dá 2,00), não presumido. Se um dia entrar um termo Tipo A com poucas observações (p.ex. coluna de leituras repetidas), remova o coverageFactor fixo para o motor derivar k por t-Student (ν_eff).",
      severity: "info",
    },
    {
      item: "Suposição t_d ≈ t_água; sem termo de gradiente de temperatura entre o sensor e a referência.",
      severity: "info",
    },
    {
      item: "Resolução e instabilidade de curto prazo da leitura do equipamento.",
      severity: "action",
      fieldKeys: ["leitura_ur"],
    },
    {
      item: "Incerteza-padrão do termômetro de referência.",
      severity: "action",
      fieldKeys: ["temperatura"],
    },
    {
      item: "Incerteza-padrão do espelho de ponto de orvalho de referência.",
      severity: "action",
      fieldKeys: ["ponto_orvalho"],
    },
    {
      item: "O campo procedureCode usa um traço (—) como espaço reservado; defina o código do procedimento do laboratório no conteúdo do certificado.",
      severity: "action",
    },
  ],
  omittedComponents: [
    {
      ref: "WMO No. 8 Anexo 4.B",
      component:
        "Coeficientes de Magnus sobre gelo (conjunto de coeficientes diferente)",
      appliesWhen: "temperatura abaixo de 0 °C",
    },
    {
      ref: "WMO No. 8 Anexo 4.B",
      component: "Termo de gradiente de temperatura (suposição t_d ≈ t_água)",
      appliesWhen: "gradiente térmico relevante entre o sensor e a referência",
    },
  ],
  workedExample: {
    scenarioKey: "ponto_23C_orvalho12C",
    provenance: "independent_reference",
    source:
      "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele",
    expected: {
      ur_referencia: "49.95436074109317",
      "erro_ur.estimate": "0.5456392589068289",
      "erro_ur.standardUncertainty": "0.770290122291377",
      "erro_ur.coverageFactor": "2",
      "erro_ur.effectiveDegreesOfFreedom": "Infinity",
      "erro_ur.expandedUncertainty": "1.540580244582754",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const humidityMagnusTemplate: TemplateModule = {
  key: "humidity-magnus",
  templateVersion: 3,
  discipline: "humidity",
  defaultName: METHOD_NAME,
  defaultAccreditedScope: false,
  citations: ["WMO No. 8 (CIMO Guide) Annex 4.B", "EA-4/02"],
  buildDraft,
  productDefinition: humidityProductDefinition,
  previewScenarios,
  governance,
};
