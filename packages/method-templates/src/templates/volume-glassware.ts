import type { MethodPreviewScenario } from "@calibra-facil/method-definition";

import { defineTemplate } from "../define-template";
import { volumeGlasswareTranslations } from "../translations/volume-glassware";
import type { MetrologyGovernance } from "../types";

const METHOD_NAME = "Calibração Gravimétrica de Volume (vidraria)";
const VOLUME_ASSET_TYPE_SLUG = "pipeta";
const methodDescription =
  "Calibração gravimétrica de vidraria volumétrica (balões, pipetas, buretas) a 20 °C: pesa-se o recipiente vazio e cheio de água; a massa de água é convertida em volume pela equação ISO 4787 / EURAMET cg-19 Eq. (1), com densidade da água pela fórmula de Tanaka (Eq. 2). A incerteza é propagada pelo motor GUM a partir das incertezas de entrada (EA-4/02 / cg-19). Rascunho pendente de revisão metrológica.";

const ROW_SCOPE = { kind: "table_row", tableKey: "determinacoes" } as const;

const determinationColumns = [
  {
    key: "volume_nominal",
    label: "Volume nominal da vidraria",
    type: "number",
    unit: "mL",
    quantityKind: "other",
  },
  {
    key: "I_L",
    label: "Pesagem do recipiente cheio (I_L)",
    type: "number",
    unit: "g",
    quantityKind: "indication",
  },
  {
    key: "I_E",
    label: "Pesagem do recipiente vazio (I_E)",
    type: "number",
    unit: "g",
    quantityKind: "indication",
  },
  {
    key: "t_w",
    label: "Temperatura da água (t_w)",
    type: "number",
    unit: "°C",
    quantityKind: "environment",
  },
  {
    key: "rho_a",
    label: "Densidade do ar (ρ_A)",
    type: "number",
    unit: "g/mL",
    quantityKind: "environment",
  },
  {
    key: "rho_b",
    label: "Densidade dos pesos de referência (ρ_B)",
    type: "number",
    unit: "g/mL",
    quantityKind: "other",
  },
  {
    key: "gamma",
    label: "Coef. de expansão cúbica do material (γ)",
    type: "number",
    quantityKind: "other",
  },
];

const dataFields = [
  {
    key: "determinacoes",
    tableRole: "calibration_points",
    pointColumn: "volume_nominal",
    label: "Determinações gravimétricas",
    type: "table",
    required: true,
    columns: determinationColumns,
  },
];

const RHO_W =
  "0.999974950 * (1 - ((t_w - 3.983035) ^ 2 * (t_w + 301.797)) / (522528.9 * (t_w + 69.34881)))";
const V0_EXPRESSION = `(I_L - I_E) / (${RHO_W} - rho_a) * (1 - rho_a / rho_b) * (1 - gamma * (t_w - 20)) + dv_men + dv_rep`;

const measurementModels = [
  {
    key: "volume_v0",
    label: "Volume a 20 °C (V₀)",
    scope: ROW_SCOPE,
    measurand: "V0",
    expression: V0_EXPRESSION,
    outputUnit: "mL",
    coverageProbability: 0.95,
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    reporting: { includeInCertificate: true, role: "measured_value" },
    quantities: [
      {
        symbol: "I_L",
        source: {
          kind: "table_column",
          tableKey: "determinacoes",
          columnKey: "I_L",
        },
        unit: "g",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.0009,
        },
      },
      {
        symbol: "I_E",
        source: {
          kind: "table_column",
          tableKey: "determinacoes",
          columnKey: "I_E",
        },
        unit: "g",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.0009,
        },
      },
      {
        symbol: "t_w",
        source: {
          kind: "table_column",
          tableKey: "determinacoes",
          columnKey: "t_w",
        },
        unit: "°C",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.0152,
        },
      },
      {
        symbol: "rho_a",
        source: {
          kind: "table_column",
          tableKey: "determinacoes",
          columnKey: "rho_a",
        },
        unit: "g/mL",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.00000176,
        },
      },
      {
        symbol: "rho_b",
        source: {
          kind: "table_column",
          tableKey: "determinacoes",
          columnKey: "rho_b",
        },
        unit: "g/mL",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.0346,
        },
      },
      {
        symbol: "gamma",
        source: {
          kind: "table_column",
          tableKey: "determinacoes",
          columnKey: "gamma",
        },
        unit: "1/°C",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.000000289,
        },
      },
      {
        symbol: "dv_men",
        source: { kind: "constant", value: 0 },
        unit: "mL",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.00866,
        },
      },
      {
        symbol: "dv_rep",
        source: { kind: "constant", value: 0 },
        unit: "mL",
        uncertainty: {
          kind: "standard",
          standardUncertainty: 0.014,
        },
        degreesOfFreedom: 9,
      },
    ],
  },
];

const certificateContent = {
  procedureCode: "EURAMET cg-19 v4.1 / ISO 4787",
  referenceStandards: ["EURAMET cg-19 v4.1", "ISO 4787:2010", "EA-4/02 M:2022"],
  certifiedValuesDisplay: "hidden",
  uncertaintyBudgetDisplay: "full",
  sections: [
    {
      kind: "paragraphs",
      title: "MÉTODO",
      paragraphs: [
        "Método gravimétrico (EURAMET cg-19 §6.1 Eq. 5 / §6.4 Eq. 16 / ISO 4787): a massa de água contida/escoada é convertida em volume a 20 °C, com a densidade da água pela fórmula de Tanaka (Eq. 2) e a densidade dos pesos de referência (ρ_B) como grandeza de entrada. O modelo soma parcelas auxiliares de valor esperado nulo para a leitura do menisco (ΔV_men) e para a repetibilidade (ΔV_rep).",
      ],
    },
    {
      kind: "definition_list",
      title: "CONVENÇÕES",
      items: [
        {
          term: "V₀",
          definition: "Volume à temperatura de referência de 20 °C.",
        },
        { term: "ρ_W", definition: "Densidade da água (Tanaka, cg-19 Eq. 2)." },
        {
          term: "ρ_B",
          definition: "Densidade dos pesos de referência (cg-19 §6.3.5).",
        },
        {
          term: "U",
          definition:
            "Incerteza expandida U = k·u_c, com k derivado dos graus de liberdade efetivos por Welch–Satterthwaite (Student-t, 95 %).",
        },
      ],
    },
    {
      kind: "paragraphs",
      title: "INCERTEZA DE MEDIÇÃO",
      paragraphs: [
        "A incerteza-padrão combinada é propagada conforme a EA-4/02 a partir das incertezas das grandezas de entrada (massa, temperatura, densidade do ar, densidade dos pesos de referência, coeficiente de expansão), além das parcelas auxiliares de leitura do menisco (cg-19 §6.3.7.1) e de repetibilidade (cg-19 §6.3.9).",
        "O fator de abrangência k não é fixado em 2: os graus de liberdade efetivos são estimados pela fórmula de Welch–Satterthwaite (cg-19 §6.7 Eq. 28 / EA-4/02 Apêndice E) e o k de Student-t para 95 % é derivado a partir deles; a parcela de repetibilidade, de graus de liberdade finitos (ν = n − 1), torna ν_eff finito (cf. cg-19 §7.1.5).",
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

const previewScenarios: readonly MethodPreviewScenario[] = [
  {
    key: "balao_100mL_20C",
    label: "Balão ~100 mL a 20 °C",
    inputs: {
      determinacoes: [
        {
          volume_nominal: 100,
          I_L: 149.82,
          I_E: 50.0,
          t_w: 20,
          rho_a: 0.0012,
          rho_b: 8.0,
          gamma: 0.00001,
        },
      ],
    },
    expected: {
      measurementModels: {
        volume_v0: {
          estimate: [100.104665735215],
          standardUncertainty: [0.01651493136661448],
          expandedUncertainty: ["0.03484345946413130"],
          coverageFactor: ["2.109815577833317"],
          effectiveDegreesOfFreedom: ["17.42759502455371"],
        },
      },
    },
  },
  {
    key: "envelope_agua_fria_5C",
    label: "Envelope: água a 5 °C (confirma ausência de DOMAIN/EXPONENT error)",
    inputs: {
      determinacoes: [
        {
          volume_nominal: 100,
          I_L: 150.0,
          I_E: 50.0,
          t_w: 5,
          rho_a: 0.0013,
          rho_b: 8.0,
          gamma: 0.00001,
        },
      ],
    },
  },
];

const governance: MetrologyGovernance = {
  summary:
    "Calibração gravimétrica de vidraria volumétrica (balão volumétrico / pipeta) à temperatura de referência t0 = 20 °C. A equação de medição foi lida do guia citado e confere; a incerteza é propagada pelo motor GUM (sem coeficientes de sensibilidade derivados à mão). RASCUNHO pendente de revisão metrológica.",
  measurand:
    "V0 = (I_L − I_E)·[1/(ρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t − t0)] + ΔV_men + ΔV_rep (ISO 4787 / cg-19 Eq. 5 e Eq. 16)",
  model: "gum_measurement_model",
  sources: [
    {
      title: "EURAMET cg-19",
      edition: "v4.1 (12/2025)",
      url: "https://www.euramet.org/Media/docs/Publications/calguides/I-CAL-GUI-019_Calibration_Guide_No._19_web.pdf",
    },
    {
      title: "ISO 4787",
      edition: "2010",
      section: "fonte da equação de volume, referenciada pela cg-19",
    },
    {
      title: "EA-4/02",
      edition: "M:2022",
      section: "Apêndice E (E.1 Welch–Satterthwaite + Tabela E.1)",
      url: "https://www.enac.es/documents/7020/635abf3f-262a-4b3b-952f-10336cdfae9e",
    },
  ],
  conformanceNotes: [
    {
      ref: "cg-19 Eq. (5) e Eq. (16)",
      note: "V0 = Δm·A·B·C + ΔV_men + ΔV_rep, sendo Δm = I_L − I_E, A = 1/(ρ_W − ρ_A), B = 1 − ρ_A/ρ_B, C = 1 − γ(t − t0). As parcelas ΔV têm valor esperado nulo: carregam apenas incerteza-padrão e graus de liberdade próprios.",
    },
    {
      ref: "cg-19 Eq. (2)",
      note: "Densidade da água ρ_W pela fórmula de Tanaka com coeficientes a1=−3.983035, a2=301.797, a3=522528.9, a4=69.34881, a5=0.999974950 g/mL (transcrição literal da p.6). Embutida na expressão de V0 para que a incerteza da temperatura se propague por ρ_W e pelo termo γ (correlacionados corretamente).",
    },
    {
      ref: "cg-19 (densidade dos pesos)",
      note: "ρ_B (densidade dos pesos de referência) promovida a grandeza de entrada, vinda do certificado do jogo de pesos ou da classe OIML R 111-1 (padrão cg-19 = 8,0 g/mL); t0 = 20 °C.",
    },
    {
      ref: "cg-19 (repetibilidade e menisco)",
      note: "ΔV_rep (repetibilidade, Tipo A, u = s(V0)/√n, ν = n − 1) e ΔV_men (leitura do menisco, Tipo B, ν = ∞). O exemplo da cg-19 e a ISO 4787 usam n = 10 enchimentos → ν = 9.",
    },
    {
      ref: "cg-19 Eq. (28) / EA-4/02 Apêndice E",
      note: "Fator de abrangência k NÃO fixado em 2: ν_eff estimado por Welch–Satterthwaite e k de Student-t para 95 % derivado pelo motor. A parcela ΔV_rep, de ν finito, torna ν_eff finito → k > 1,96 (cf. o exemplo da cg-19: ν_eff = 19 → k ≈ 2,15).",
    },
    {
      ref: "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
      note: "Regra declarada para os graus de liberdade do fator de abrangência: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de abrangência e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados sob as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
    },
    {
      ref: "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
      note: "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as demais somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado diz de qual distribuição ele vem. O motor identifica a contribuição dominante; a tela de revisão a mostra.",
    },
  ],
  verificarItems: [
    {
      ref: "cg-19 / CIPM (incertezas de entrada)",
      item: "As INCERTEZAS-PADRÃO de entrada são valores REPRESENTATIVOS, retirados do exemplo trabalhado da cg-19 v4.1 (Tabela 2). O metrologista deve substituí-las pelas dos seus próprios certificados (balança, termômetro, jogo de pesos, densidade do ar) e pela série de repetibilidade do laboratório.",
      severity: "action",
      fieldKeys: [
        "I_L",
        "I_E",
        "t_w",
        "rho_a",
        "rho_b",
        "gamma",
        "dv_men",
        "dv_rep",
      ],
    },
    {
      ref: "cg-19 (densidade do ar)",
      item: "ρ_A é tomada como entrada; a cg-19 a deriva de T/P/UR ambientes (CIPM). Inserida diretamente nesta versão.",
      severity: "action",
      fieldKeys: ["rho_a"],
    },
    {
      ref: "cg-19 (densidade dos pesos)",
      item: "ρ_B (densidade dos pesos de referência) vem do certificado do jogo de pesos ou da classe OIML R 111-1; o padrão 8,0 g/mL é apenas representativo.",
      severity: "action",
      fieldKeys: ["rho_b"],
    },
    {
      ref: "cg-19 / ISO 4787 (repetibilidade)",
      item: "ΔV_rep (repetibilidade): magnitude provisória; o laboratório define u = s(V0)/√n da sua própria série. Os graus de liberdade ν = n − 1 (n = 10 enchimentos → ν = 9) é o que torna ν_eff finito e faz o motor derivar k > 1,96.",
      severity: "action",
      fieldKeys: ["dv_rep"],
    },
    {
      ref: "cg-19 (menisco)",
      item: "ΔV_men (leitura do menisco): magnitude provisória, distribuição retangular (divisor √3) ou triangular (divisor √6) conforme o arranjo óptico; o laboratório informa a incerteza-padrão já reduzida.",
      severity: "action",
      fieldKeys: ["dv_men"],
    },
    {
      item: "O slug do tipo de equipamento é 'pipeta' — vale também para balão volumétrico / bureta.",
      severity: "info",
    },
    {
      ref: "cg-19 (expansão cúbica)",
      item: "Coeficiente de expansão cúbica = 3 × linear (cg-19, nota).",
      severity: "action",
      fieldKeys: ["gamma"],
    },
    {
      ref: "cg-19 (correlações)",
      item: "Sem correlações modeladas entre as grandezas de entrada (p.ex. densidade-da-água/temperatura tratadas pela ρ_W(t_w) embutida).",
      severity: "info",
    },
  ],
  omittedComponents: [
    {
      ref: "cg-19 (manuseio)",
      component: "manuseio do instrumento (pipetas de pistão)",
      appliesWhen:
        "instrumentos de pistão ou variabilidade de manuseio relevante",
    },
    {
      ref: "cg-19 (evaporação)",
      component: "evaporação",
      appliesWhen: "exposição prolongada ou balança sem proteção",
    },
  ],
  workedExample: {
    scenarioKey: "balao_100mL_20C",
    provenance: "independent_reference",
    source:
      "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele; k da distribuição t de Student a 95 % com o ν_eff de Welch–Satterthwaite truncado para o inteiro imediatamente inferior",
    expected: {
      "volume_v0.estimate": "100.104665735215",
      "volume_v0.standardUncertainty": "0.01651493136661448",
      "volume_v0.effectiveDegreesOfFreedom": "17.42759502455371",
      "volume_v0.coverageFactor": "2.109815577833317",
      "volume_v0.expandedUncertainty": "0.03484345946413130",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const volumeGlasswareTemplate = defineTemplate({
  key: "volume-glassware",
  templateVersion: 4,
  discipline: "volume",
  defaultAccreditedScope: false,
  citations: ["EURAMET cg-19 v4.1", "ISO 4787:2010", "EA-4/02 M:2022"],
  assetTypeSlug: VOLUME_ASSET_TYPE_SLUG,
  source: {
    name: METHOD_NAME,
    description: methodDescription,
    dataFields,
    formulas: [],
    measurementModels,
    certificateContent,
    previewScenarios,
    governance,
  },
  translations: volumeGlasswareTranslations,
});
