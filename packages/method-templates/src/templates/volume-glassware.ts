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
    key: "t_a",
    label: "Temperatura do ar (t_A0)",
    type: "number",
    unit: "°C",
    quantityKind: "environment",
  },
  {
    key: "amplitude_t_w",
    label: "Maior diferença de temperatura dentro da água (t_max − t_min)",
    type: "number",
    unit: "°C",
    quantityKind: "environment",
  },
  {
    key: "pureza_agua",
    label: "Limite da diferença de densidade por pureza da água (ppm)",
    type: "number",
    quantityKind: "other",
  },
  {
    key: "u_evaporacao",
    label: "Incerteza-padrão da evaporação (u(δV_evap))",
    type: "number",
    unit: "mL",
    quantityKind: "uncertainty",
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
const RHO_W_AT = RHO_W.replaceAll("t_w", "(t_w + dt_w)");
const V0_EXPRESSION = `(I_L - I_E) / (${RHO_W_AT} + drho_w_form + drho_w_pur - rho_a) * (1 - rho_a / rho_b) * (1 - gamma * (t_w + dt_w + dt_s - 20)) + dv_men + dv_evap + dv_rep`;

const measurementModels = [
  {
    key: "volume_v0",
    label: "Volume a 20 °C (V₀)",
    scope: ROW_SCOPE,
    measurand: "V0",
    expression: V0_EXPRESSION,
    outputUnit: "mL",
    coverageProbability: 0.9545,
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
          standardUncertainty: 0.0045,
        },
      },
      {
        symbol: "dt_w",
        label: "Não homogeneidade da temperatura da água",
        source: { kind: "constant", value: 0 },
        unit: "°C",
        uncertainty: { kind: "rectangular", halfWidth: "amplitude_t_w / 2" },
      },
      {
        symbol: "dt_s",
        label: "Diferença de temperatura entre a água e o instrumento",
        source: { kind: "constant", value: 0 },
        unit: "°C",
        uncertainty: { kind: "rectangular", halfWidth: "abs(t_a - t_w) / 8" },
      },
      {
        symbol: "drho_w_form",
        label: "Fórmula da densidade da água (Tanaka)",
        source: { kind: "constant", value: 0 },
        unit: "g/mL",
        uncertainty: { kind: "standard", standardUncertainty: 0.00000045 },
      },
      {
        symbol: "drho_w_pur",
        label: "Pureza da água",
        source: { kind: "constant", value: 0 },
        unit: "g/mL",
        uncertainty: {
          kind: "rectangular",
          halfWidth: "pureza_agua * 0.000001",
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
        symbol: "dv_evap",
        label: "Evaporação",
        source: { kind: "constant", value: 0 },
        unit: "mL",
        uncertainty: { kind: "standard", standardUncertainty: "u_evaporacao" },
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
            "Incerteza expandida U = k·u_c, com k derivado dos graus de liberdade efetivos por Welch–Satterthwaite (Student-t, 95,45 %).",
        },
      ],
    },
    {
      kind: "paragraphs",
      title: "INCERTEZA DE MEDIÇÃO",
      paragraphs: [
        "A incerteza-padrão combinada é propagada conforme a EA-4/02 a partir das incertezas das grandezas de entrada da equação (5) da EURAMET cg-19: as pesagens, a temperatura da água, a não homogeneidade dessa temperatura e a diferença entre ela e a do instrumento (cg-19 §6.3.2), a densidade da água com a incerteza da fórmula de Tanaka e a da pureza da água (§6.3.3), a densidade do ar com a da fórmula CIPM (§6.3.4), a densidade dos pesos de referência, o coeficiente de expansão, e as parcelas de leitura do menisco (§6.3.7.1), de evaporação (§6.3.8) e de repetibilidade (§6.3.9).",
        "O fator de abrangência k não é fixado em 2: os graus de liberdade efetivos são estimados pela fórmula de Welch–Satterthwaite (cg-19 §6.7 Eq. 28 / EA-4/02 Apêndice E) e o k de Student-t para 95,45 % é derivado a partir deles; a parcela de repetibilidade, de graus de liberdade finitos (ν = n − 1), torna ν_eff finito (cf. cg-19 §7.1.5).",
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
    key: "balao_1000mL_cg19",
    label: "Balão de 1000 mL (EURAMET cg-19 v4.1, Exemplo 1)",
    inputs: {
      determinacoes: [
        {
          volume_nominal: 1000,
          I_L: 1396.9505,
          I_E: 400,
          t_w: 19.11,
          t_a: 19.31,
          amplitude_t_w: 0,
          pureza_agua: 5,
          u_evaporacao: 0,
          rho_a: 0.0012,
          rho_b: 8.0,
          gamma: 0.00001,
        },
      ],
    },
    expected: {
      measurementModels: {
        volume_v0: {
          estimate: ["999.6224383804939"],
          standardUncertainty: ["0.01687621220557533"],
          effectiveDegreesOfFreedom: ["19.00335482292604"],
          coverageFactor: ["2.140496629911142"],
          expandedUncertainty: ["0.03612347535169926"],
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
          t_a: 5.5,
          amplitude_t_w: 0.02,
          pureza_agua: 10,
          u_evaporacao: 0.001,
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
    "V0 = (I_L − I_E)·[1/(ρ_W(t_W + δt_W) + δρ_W,form + δρ_W − ρ_A)]·(1 − ρ_A/ρ_B)·[1 − γ(t_W + δt_W + δt_s − t0)] + ΔV_men + ΔV_evap + ΔV_rep (ISO 4787 / cg-19 Eq. 5 e Eq. 16)",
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
      note: "Fator de abrangência k NÃO fixado em 2: ν_eff estimado por Welch–Satterthwaite e k de Student-t para 95,45 % derivado pelo motor, como na tabela de fatores da EA-4/02 e na do exemplo da cg-19. A parcela ΔV_rep, de ν finito, torna ν_eff finito → k > 2 (no exemplo da cg-19: ν_eff = 19 → k = 2,14).",
    },
    {
      ref: "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
      note: "Regra declarada para os graus de liberdade do fator de abrangência: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de abrangência e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados sob as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
    },
    {
      ref: "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
      note: "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as demais somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado diz de qual distribuição ele vem. O motor identifica a contribuição dominante; a tela de revisão a mostra. O método só toma o fator da distribuição quando o intervalo que ele dá cobre a probabilidade declarada a menos de 0,5 ponto percentual (para uma retangular a 95,45 %, quando as demais somam no máximo 0,114 dela); fora disso mantém o fator de Student, e o certificado diz que o intervalo cobre mais que a probabilidade declarada.",
    },
    {
      ref: "cg-19 (termos da equação 5)",
      note: "A equação 5 da cg-19 traz termos que o modelo inclui: δt_W, a não homogeneidade da temperatura da água, retangular de meia largura (t_max − t_min)/2; δt_s, a diferença entre a temperatura da água e a do instrumento, retangular de meia largura |t_A0 − t_W|/8 (a abordagem conservadora do guia); δρ_W,form, a incerteza da fórmula de Tanaka, 4,5 × 10⁻⁷ g/mL, que o guia diz ser preciso somar; δρ_W, a pureza da água, retangular com o limite em ppm que o laboratório declara (de poucos ppm, em água pura de composição controlada, a 20 ppm); ΔV_evap, a evaporação. A incerteza da fórmula CIPM da densidade do ar (2,4 × 10⁻⁴ relativa) já está dentro de u(ρ_A), como na equação 12 do guia.",
    },
    {
      ref: "cg-19 (Exemplo 1)",
      note: "O exemplo do balão de 1000 mL é reproduzido nos algarismos impressos de u (0,017 mL), ν_eff (19) e U (0,036 mL). Duas diferenças têm causa no próprio guia: o volume sai 999,622 mL e não 999,628 mL, porque a densidade da água pela fórmula de Tanaka a 19,11 °C é 0,998386 g/mL e o volume impresso supõe 0,998381 g/mL, sem dizer por quê; e k sai 2,14, não 2,15, porque o motor toma k em ν = 19, o inteiro imediatamente inferior a ν_eff, enquanto o guia lê a linha ν = 18 da tabela. A incerteza da temperatura entra uma só vez, pela fórmula de Tanaka e pelo termo de expansão; o guia soma u(ρ_W,t) = 1,24 × 10⁻⁶ g/mL, onde a sua equação 10 dá 8,86 × 10⁻⁷ g/mL com o seu próprio u(t_W) = 0,0045 °C.",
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
    {
      ref: "cg-19 (temperatura, pureza e evaporação)",
      item: "Informe por determinação a temperatura do ar (para a diferença entre a água e o instrumento), a maior diferença de temperatura medida dentro da água, o limite de pureza da água em ppm e a incerteza-padrão da evaporação (zero quando a pesagem segue o ajuste do menisco ou o instrumento é tampado).",
      severity: "action",
      fieldKeys: ["t_a", "amplitude_t_w", "pureza_agua", "u_evaporacao"],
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
      ref: "cg-19 (correlação entre as pesagens)",
      component:
        "a correlação r(I_L, I_E) entre as pesagens do recipiente cheio e vazio, que o guia chama de fraca e possivelmente desprezível, sem lhe dar valor",
      appliesWhen:
        "quando o laboratório a estimou: declare-a como correlação entre I_L e I_E no modelo",
    },
    {
      ref: "cg-19 (massa)",
      component:
        "δm, influências sobre a massa que u(I_L) e u(I_E) não cobrem, para as quais o guia não dá valor",
      appliesWhen: "quando o laboratório as identificar",
    },
  ],
  workedExample: {
    scenarioKey: "balao_1000mL_cg19",
    provenance: "independent_reference",
    source:
      "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele; k da distribuição t de Student a 95,45 % com o ν_eff de Welch–Satterthwaite truncado para o inteiro imediatamente inferior",
    expected: {
      "volume_v0.estimate": "999.6224383804939",
      "volume_v0.standardUncertainty": "0.01687621220557533",
      "volume_v0.effectiveDegreesOfFreedom": "19.00335482292604",
      "volume_v0.coverageFactor": "2.140496629911142",
      "volume_v0.expandedUncertainty": "0.03612347535169926",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const volumeGlasswareTemplate = defineTemplate({
  key: "volume-glassware",
  templateVersion: 6,
  discipline: "volume",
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
