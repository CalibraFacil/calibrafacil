import type { MethodPreviewScenario } from "@calibra-facil/method-definition";

import { defineTemplate } from "../define-template";
import { forceIndicationTranslations } from "../translations/force-indication";
import type { MetrologyGovernance } from "../types";

const METHOD_NAME = "Calibração de Força por Erro de Indicação";
const FORCE_ASSET_TYPE_SLUG = "dinamometro";
const methodDescription =
  "Calibração de instrumentos de medição de força (dinamômetros/células de carga) por comparação direta contra uma força de referência. Erro de indicação E = leitura média − valor de referência; incerteza expandida combinando repetibilidade (Tipo A), resolução (contada duas vezes → triangular r/√6), a contribuição do padrão (W_cal/2 com o k do certificado), deriva de sensibilidade e temperatura, por soma quadrática (EURAMET cg-04 eq. 26). Fator de abrangência k por Welch–Satterthwaite + t-Student a 95,45% (EA-4/02 Apêndice E). Rascunho pendente de revisão metrológica.";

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
    role: "reading",
    label: "Leitura 1",
    type: "number",
    unit: "N",
    quantityKind: "indication",
  },
  {
    key: "leitura_2",
    role: "reading",
    label: "Leitura 2",
    type: "number",
    unit: "N",
    quantityKind: "indication",
  },
  {
    key: "leitura_3",
    role: "reading",
    label: "Leitura 3",
    type: "number",
    unit: "N",
    quantityKind: "indication",
  },
];

const dataFields = [
  {
    key: "pontos_forca",
    tableRole: "calibration_points",
    pointColumn: "valor_referencia",
    label: "Pontos de calibração de força",
    type: "table",
    required: true,
    columns: forceColumns,
  },
];

const TABLE = "pontos_forca";

const fromColumn = (columnKey: string) => ({
  kind: "table_column",
  tableKey: TABLE,
  columnKey,
});

const measurementModels = [
  {
    key: "erro_forca",
    label: "Erro de indicação (E)",
    scope: ROW_SCOPE,
    measurand: "E",
    expression:
      "F_i - F_ref + dF_res_zero + dF_res_carga + dF_deriva + dF_temperatura",
    outputUnit: "N",
    coverageProbability: "0.9545",
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    reporting: { includeInCertificate: true, role: "primary_result" },
    quantities: [
      {
        symbol: "F_i",
        label: "Indicação média do instrumento",
        unit: "N",
        uncertainty: {
          kind: "typeA",
          observations: {
            kind: "values",
            sources: ["leitura_1", "leitura_2", "leitura_3"].map(fromColumn),
          },
        },
      },
      {
        symbol: "F_ref",
        label: "Força de referência",
        unit: "N",
        source: fromColumn("valor_referencia"),
        uncertainty: {
          kind: "normal",
          expandedUncertainty: "incerteza_referencia",
          coverageFactor: "k_referencia",
        },
      },
      {
        symbol: "dF_res_zero",
        label: "Resolução da leitura do zero",
        unit: "N",
        source: { kind: "constant", value: 0 },
        uncertainty: { kind: "rectangular", halfWidth: "resolucao / 2" },
      },
      {
        symbol: "dF_res_carga",
        label: "Resolução da leitura sob carga",
        unit: "N",
        source: { kind: "constant", value: 0 },
        uncertainty: { kind: "rectangular", halfWidth: "resolucao / 2" },
      },
      {
        symbol: "dF_deriva",
        label: "Deriva da sensibilidade",
        unit: "N",
        source: { kind: "constant", value: 0 },
        uncertainty: { kind: "standard", standardUncertainty: "u_deriva" },
      },
      {
        symbol: "dF_temperatura",
        label: "Efeito da temperatura",
        unit: "N",
        source: { kind: "constant", value: 0 },
        uncertainty: { kind: "standard", standardUncertainty: "u_temperatura" },
      },
    ],
  },
];

const certificateContent = {
  procedureCode: "—",
  referenceStandards: ["EURAMET cg-04 v3.0", "EA-4/02 M:2022"],
  certifiedValuesDisplay: "hidden",
  uncertaintyBudgetDisplay: "full",
  sections: [
    {
      kind: "paragraphs",
      title: "MÉTODO",
      paragraphs: [
        "A calibração é realizada por comparação direta entre a força de referência aplicada e a indicação do instrumento. O erro de indicação é E = indicação média − valor de referência (EURAMET cg-04 §6 / ISO 376).",
      ],
    },
    {
      kind: "definition_list",
      title: "CONVENÇÕES",
      items: [
        {
          term: "VC",
          definition: "Valor convencional da força de referência.",
        },
        { term: "E", definition: "Erro de indicação (indicação − VC)." },
        {
          term: "U",
          definition:
            "Incerteza expandida (U = k·u_c), com k informado junto ao resultado.",
        },
        {
          term: "k",
          definition:
            "Fator de abrangência por t-Student a ≈95,45% (Welch–Satterthwaite); varia com os graus de liberdade efetivos.",
        },
      ],
    },
    {
      kind: "paragraphs",
      title: "INCERTEZA DE MEDIÇÃO",
      paragraphs: [
        "A incerteza-padrão combinada foi determinada conforme a EURAMET cg-04 §7.1 (eq. 26) e a EA-4/02, combinando por soma quadrática as contribuições de repetibilidade (Tipo A), resolução (contada no zero e na carga), padrão de referência, deriva de sensibilidade e efeito de temperatura.",
        "A incerteza expandida é U = k·u_c, com o fator de abrangência k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t-Student para uma probabilidade de abrangência de aproximadamente 95,45% (EA-4/02 Apêndice E). Como o ensaio usa 3 leituras (menos de 10 observações), um k = 2 fixo não é aplicável (EA-4/02 §5.3): k tende a 2 quando os termos Tipo B predominam e aumenta quando a repetibilidade predomina. Quando uma contribuição retangular domina (as demais somam no máximo 0,3 dela), k é o fator da distribuição retangular, 1,65 para 95 % (EA-4/02 §S9.14).",
        "Contribuições situacionais da EURAMET cg-04 §7.1 (reversibilidade/histerese, carregamento de extremidade, componentes parasitas/reprodutibilidade, perfil tempo-carga, aproximações à equação de interpolação, indicador substituto, força dinâmica e efeitos eletromagnéticos) são incluídas pelo laboratório quando aplicáveis — ver a lista “Componentes omitidos” do método, que indica onde e quando cada uma se aplica.",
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
    key: "ponto_1kN",
    label: "Ponto de 1 kN, U_padrão 0,5 N (k=2), resolução 0,1 N",
    inputs: {
      pontos_forca: [
        {
          valor_referencia: 1000,
          incerteza_referencia: 0.5,
          k_referencia: 2,
          resolucao: 0.1,
          u_deriva: 0,
          u_temperatura: 0,
          leitura_1: 1000.2,
          leitura_2: 1000.1,
          leitura_3: 1000.3,
        },
      ],
    },
    expected: {
      measurementModels: {
        erro_forca: {
          estimate: [0.2],
          standardUncertainty: [0.2598076211353316],
          effectiveDegreesOfFreedom: ["820.125"],
          coverageFactor: ["2.003055793866822"],
          expandedUncertainty: ["0.5204091608058821"],
        },
      },
    },
  },
  {
    key: "ponto_1kN_repeti_domina",
    label: "Ponto de 1 kN com U_padrão 0,01 N — repetibilidade domina",
    inputs: {
      pontos_forca: [
        {
          valor_referencia: 1000,
          incerteza_referencia: 0.01,
          k_referencia: 2,
          resolucao: 0.001,
          u_deriva: 0,
          u_temperatura: 0,
          leitura_1: 1000.2,
          leitura_2: 1000.1,
          leitura_3: 1000.3,
        },
      ],
    },
    expected: {
      measurementModels: {
        erro_forca: {
          estimate: [0.2],
          standardUncertainty: [0.05795256681114306],
          effectiveDegreesOfFreedom: [2.030314005],
          coverageFactor: ["4.526550760081991"],
          expandedUncertainty: ["0.262325235347682"],
        },
      },
    },
  },
];

const governance: MetrologyGovernance = {
  summary:
    "Calibração de força por erro de indicação (dinamômetro / célula de carga) por comparação direta contra uma força de referência. RASCUNHO pendente de revisão metrológica: modela repetibilidade, resolução (no zero e na carga), padrão de referência, deriva e temperatura; demais contribuições da cg-04 são situacionais (ver Componentes omitidos).",
  measurand: "E = leitura média − força de referência",
  model: "gum_measurement_model",
  sources: [
    {
      title: "EURAMET cg-04",
      edition: "v3.0 (02/2022)",
      section: "eq. (26) + Anexo A eq. (19) + Anexo B",
      url: "https://www.euramet.org/Media/docs/Publications/calguides/I-CAL-GUI-004_Calibration_Guideline_No._4_web.pdf",
    },
    {
      title: "EA-4/02",
      edition: "M:2022",
      section: "Apêndice E (eq. E.1 + Tabela E.1)",
      url: "https://www.enac.es/documents/7020/635abf3f-262a-4b3b-952f-10336cdfae9e",
    },
  ],
  conformanceNotes: [
    {
      ref: "cg-04 v3.0 eq. (26)",
      note: "As contribuições são somadas por quadratura (RSS) e a incerteza expandida é W = k·w_c. Este template soma repetibilidade, resolução, padrão de referência, deriva de sensibilidade e temperatura nessa forma; o k é calculado, não fixado em 2.",
    },
    {
      ref: 'cg-04 v3.0 ("Calibration uncertainty")',
      note: "A contribuição do padrão de referência é W_cal/2 — metade da incerteza expandida da Seção 6, ou seja, a incerteza expandida do certificado dividida pelo fator k DESSE certificado. Por isso u_referencia = incerteza_referencia / k_referencia (o k é informado, não presumido).",
    },
    {
      ref: "cg-04 v3.0 Anexo A eq. (19) + Anexo B (w_res)",
      note: "A resolução do indicador é contada DUAS vezes (leitura no zero E na carga), cada parcela retangular r/(2√3), por quadratura — o que equivale a uma distribuição triangular r/√6. Por isso u_resolucao = resolucao/√6 (não resolucao/√12).",
    },
    {
      ref: "EA-4/02 M:2022 Apêndice E",
      note: "Um k = 2 fixo exige que nenhum termo Tipo A venha de menos de dez observações. Como o ensaio usa 3 leituras (ν = n−1 = 2), o k é obtido por ν_eff de Welch–Satterthwaite (eq. E.1) e t-Student a 95,45% (Tabela E.1); termos Tipo B têm ν=∞.",
    },
    {
      ref: "cg-04 v3.0 / ISO 376",
      note: "O modelo de erro de indicação E = indicação média − valor de referência segue a calibração de instrumentos de medição de força (ISO 376) descrita na Seção 6.",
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
      ref: "cg-04 v3.0 (w_drift)",
      item: "VALOR a informar: incerteza-padrão da deriva de sensibilidade (u_deriva). Retangular, ± a maior variação entre calibrações adjacentes dividida por √3. Use 0 só se não houver histórico de deriva; do contrário informe o valor do seu instrumento.",
      severity: "action",
      fieldKeys: ["u_deriva", "dF_deriva"],
    },
    {
      ref: "cg-04 v3.0 eq. (29) (w_TCS)",
      item: "VALOR a informar: incerteza-padrão por efeito de temperatura na sensibilidade (u_temperatura), eq. 29, retangular. Use 0 quando o uso for na temperatura de calibração; fora dela, informe o valor pelo coeficiente TCS do seu sensor.",
      severity: "action",
      fieldKeys: ["u_temperatura", "dF_temperatura"],
    },
    {
      ref: 'cg-04 v3.0 ("Calibration uncertainty" = W_cal/2)',
      item: "O valor convencional, a incerteza expandida U e o fator k do padrão de referência são preenchidos automaticamente a partir do padrão de referência selecionado (editável); confira-os contra o certificado do padrão antes de emitir.",
      severity: "action",
      fieldKeys: ["k_referencia", "incerteza_referencia"],
    },
    {
      ref: "cg-04 v3.0 / ISO 376",
      item: "Repetibilidade (Tipo A) usa a incerteza-padrão da MÉDIA = s/√n (n=3). Se o resultado se aplicar a uma leitura única em vez da média, usa-se s diretamente — ponto de decisão para revisão.",
      severity: "info",
      fieldKeys: ["F_i"],
    },
    {
      ref: "cg-04 v3.0 (contribuições situacionais)",
      item: "As contribuições situacionais da cg-04 (reversibilidade, carregamento de extremidade, parasitas/reprodutibilidade, perfil tempo-carga, aproximações à interpolação, indicador substituto, força dinâmica, eletromagnéticas) NÃO estão no modelo; some-as quando o uso se enquadrar no caso indicado em Componentes omitidos.",
      severity: "action",
      fieldKeys: ["erro_forca"],
    },
  ],
  omittedComponents: [
    {
      ref: "cg-04 v3.0 eq. (27)",
      component:
        "Reversibilidade / histerese — w_rev = v/(100%·√3) (retangular), v = erro de reversibilidade relativo (ISO 376)",
      appliesWhen:
        "uso em medições de força decrescente, sem correção pelos dados de calibração",
    },
    {
      ref: "cg-04 v3.0 (carregamento de extremidade)",
      component:
        "Condições de carregamento de extremidade (end-loading) — ensaio do bearing pad da ISO 376",
      appliesWhen:
        "uso em compressão fora das condições do ensaio de carregamento da ISO 376, ou uso em tração",
    },
    {
      ref: "cg-04 v3.0 (parasitas / reprodutibilidade)",
      component:
        "Componentes parasitas / reprodutibilidade (rotação/reposicionamento) — a reprodutibilidade só vale para a média de 3 corridas na máquina de calibração",
      appliesWhen:
        "uso sujeito a forças parasitas maiores que as da calibração; some o componente girando o instrumento no eixo entre corridas",
    },
    {
      ref: "cg-04 v3.0 (perfil tempo-carga)",
      component:
        "Perfil tempo-carga — diferença entre a espera de 30 s da ISO 376 e o uso subsequente (p.ex. ISO 7500-1)",
      appliesWhen:
        "instrumento sensível ao tempo de carga; some quando creep/deriva não cobrirem o efeito",
    },
    {
      ref: "cg-04 v3.0 (aproximações à equação)",
      component:
        "Aproximações lineares à equação de interpolação / equação de calibração",
      appliesWhen:
        "uso de interpolação linear entre pontos no indicador em vez da equação de calibração do certificado",
    },
    {
      ref: "cg-04 v3.0 (indicador substituto)",
      component:
        "Efeito de indicador substituto — desvio entre o indicador da calibração e o de uso",
      appliesWhen:
        "transdutor usado com indicador diferente daquele da calibração",
    },
    {
      ref: "cg-04 v3.0 (força dinâmica)",
      component:
        "Natureza dinâmica da força medida — exige análise de medição dinâmica (não detalhada na cg-04)",
      appliesWhen: "uso sob condições dinâmicas (resposta em frequência)",
    },
    {
      ref: "cg-04 v3.0 (efeitos eletromagnéticos)",
      component:
        "Efeitos eletromagnéticos (EMC) — podem afetar significativamente a medição",
      appliesWhen:
        "uso em ambiente sujeito a interferência eletromagnética relevante",
    },
  ],
  workedExample: {
    scenarioKey: "ponto_1kN",
    provenance: "independent_reference",
    source:
      "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele",
    expected: {
      "erro_forca.estimate": "0.2",
      "erro_forca.standardUncertainty": "0.2598076211353316",
      "erro_forca.coverageFactor": "2.003055793866822",
      "erro_forca.expandedUncertainty": "0.5204091608058821",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const forceIndicationTemplate = defineTemplate({
  key: "force-indication",
  templateVersion: 5,
  discipline: "force",
  defaultAccreditedScope: false,
  citations: ["EURAMET cg-04 v3.0", "EA-4/02 M:2022"],
  assetTypeSlug: FORCE_ASSET_TYPE_SLUG,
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
  translations: forceIndicationTranslations,
});
