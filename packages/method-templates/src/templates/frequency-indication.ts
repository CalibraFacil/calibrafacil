import type { MethodPreviewScenario } from "@calibra-facil/method-definition";

import { defineTemplate } from "../define-template";
import { frequencyIndicationTranslations } from "../translations/frequency-indication";
import type { MetrologyGovernance } from "../types";

const METHOD_NAME = "Calibração de Tacômetro por Erro de Indicação";
const TACHOMETER_ASSET_TYPE_SLUG = "tacometro";
const methodDescription =
  "Calibração de tacômetros por comparação direta da rotação indicada contra uma referência (rpm). Erro de indicação E = leitura média − valor de referência; incerteza expandida combinando repetibilidade (Tipo A), resolução do instrumento, a contribuição do padrão (U do certificado ÷ o k do próprio certificado), deriva/envelhecimento do padrão e resolução de leitura do padrão, por soma quadrática (EA-4/02). Fator de abrangência k por Welch–Satterthwaite + t-Student a 95,45% (EA-4/02 Apêndice E). Não há guia de disciplina dedicado para frequência/rotação — apenas a EA-4/02 genérica. Rascunho pendente de revisão metrológica.";

const ROW_SCOPE = { kind: "table_row", tableKey: "pontos_rotacao" } as const;

const tachometerColumns = [
  {
    key: "valor_referencia",
    label: "Rotação de referência (valor convencional)",
    type: "number",
    unit: "rpm",
    quantityKind: "reference",
    role: "standard_value",
    standardValue: {
      matchBy: "nominal",
      targetColumns: {
        value: "valor_referencia",
        expandedUncertainty: "incerteza_referencia",
        coverageFactor: "k_referencia",
        drift: "deriva_padrao",
      },
    },
  },
  {
    key: "incerteza_referencia",
    label: "Incerteza expandida do padrão (U)",
    type: "number",
    unit: "rpm",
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
    unit: "rpm",
    quantityKind: "resolution",
  },
  {
    key: "deriva_padrao",
    label: "Limite de deriva/envelhecimento do padrão (± variação máxima)",
    type: "number",
    unit: "rpm",
    quantityKind: "uncertainty",
  },
  {
    key: "u_resolucao_referencia",
    label: "Incerteza de resolução de leitura do padrão",
    type: "number",
    unit: "rpm",
    quantityKind: "uncertainty",
  },
  {
    key: "leitura_1",
    role: "reading",
    label: "Leitura 1",
    type: "number",
    unit: "rpm",
    quantityKind: "indication",
  },
  {
    key: "leitura_2",
    role: "reading",
    label: "Leitura 2",
    type: "number",
    unit: "rpm",
    quantityKind: "indication",
  },
  {
    key: "leitura_3",
    role: "reading",
    label: "Leitura 3",
    type: "number",
    unit: "rpm",
    quantityKind: "indication",
  },
];

const dataFields = [
  {
    key: "pontos_rotacao",
    tableRole: "calibration_points",
    pointColumn: "valor_referencia",
    label: "Pontos de calibração de rotação",
    type: "table",
    required: true,
    columns: tachometerColumns,
  },
];

const TABLE = "pontos_rotacao";

const fromColumn = (columnKey: string) => ({
  kind: "table_column",
  tableKey: TABLE,
  columnKey,
});

const measurementModels = [
  {
    key: "erro_rotacao",
    label: "Erro de indicação (E)",
    scope: ROW_SCOPE,
    measurand: "E",
    expression: "n_i - n_ref + dn_res + dn_deriva + dn_res_ref",
    outputUnit: "rpm",
    coverageProbability: "0.9545",
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    reporting: { includeInCertificate: true, role: "primary_result" },
    quantities: [
      {
        symbol: "n_i",
        label: "Indicação média do tacômetro",
        unit: "rpm",
        uncertainty: {
          kind: "typeA",
          observations: {
            kind: "values",
            sources: ["leitura_1", "leitura_2", "leitura_3"].map(fromColumn),
          },
        },
      },
      {
        symbol: "n_ref",
        label: "Rotação de referência",
        unit: "rpm",
        source: fromColumn("valor_referencia"),
        uncertainty: {
          kind: "normal",
          expandedUncertainty: "incerteza_referencia",
          coverageFactor: "k_referencia",
        },
      },
      {
        symbol: "dn_res",
        label: "Resolução do tacômetro",
        unit: "rpm",
        source: { kind: "constant", value: 0 },
        uncertainty: { kind: "rectangular", halfWidth: "resolucao / 2" },
      },
      {
        symbol: "dn_deriva",
        label: "Deriva e envelhecimento do padrão de referência",
        unit: "rpm",
        source: { kind: "constant", value: 0 },
        uncertainty: { kind: "rectangular", halfWidth: "deriva_padrao" },
      },
      {
        symbol: "dn_res_ref",
        label: "Resolução de leitura do padrão de referência",
        unit: "rpm",
        source: { kind: "constant", value: 0 },
        uncertainty: {
          kind: "standard",
          standardUncertainty: "u_resolucao_referencia",
        },
      },
    ],
  },
];

const certificateContent = {
  procedureCode: "—",
  referenceStandards: ["EA-4/02 M:2022"],
  certifiedValuesDisplay: "hidden",
  uncertaintyBudgetDisplay: "full",
  sections: [
    {
      kind: "paragraphs",
      title: "MÉTODO",
      paragraphs: [
        "A calibração é realizada por comparação direta entre a rotação de referência e a indicação do tacômetro. O erro de indicação é E = indicação média − valor de referência.",
      ],
    },
    {
      kind: "definition_list",
      title: "CONVENÇÕES",
      items: [
        {
          term: "VC",
          definition: "Valor convencional da rotação de referência.",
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
        "A incerteza-padrão combinada foi determinada conforme a EA-4/02 (§4.1), combinando por soma quadrática as contribuições de repetibilidade (Tipo A), resolução do instrumento, padrão de referência, deriva/envelhecimento do padrão e resolução de leitura do padrão.",
        "A incerteza expandida é U = k·u_c, com o fator de abrangência k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t-Student para uma probabilidade de abrangência de aproximadamente 95,45% (EA-4/02 Apêndice E). Como o ensaio usa 3 leituras (menos de 10 observações), um k = 2 fixo não é aplicável (EA-4/02 §5.3): k tende a 2 quando os termos Tipo B predominam e aumenta quando a repetibilidade predomina. Quando uma contribuição retangular domina (as demais somam no máximo 0,3 dela), k é o fator da distribuição retangular, 1,65 para 95 % (EA-4/02 §S9.14). O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as demais contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as demais em 0,3 dela); uma contribuição de poucos graus de liberdade entra ampliada pelo próprio fator de Student.",
        "Rastreabilidade: a rotação de referência é rastreável ao SI (segundo / hertz) pela cadeia de calibração do padrão de referência declarada no seu certificado; este método não adiciona padrão de tempo/frequência próprio. Não há guia de disciplina dedicado para rotação/frequência — aplica-se a EA-4/02 genérica, que pode precisar de complemento específico do campo (§1.1).",
        "Contribuições de disciplina não modeladas (reprodutibilidade entre montagem/ângulo, base de tempo/gate-time, quantização de estroboscópio para captação óptica vs. contato) são incluídas pelo laboratório quando aplicáveis — ver a lista “Componentes omitidos” do método, que indica onde e quando cada uma se aplica.",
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
    key: "ponto_1500rpm",
    label: "Ponto de 1500 rpm, U_padrão 1,0 rpm (k=2), resolução 1 rpm",
    inputs: {
      pontos_rotacao: [
        {
          valor_referencia: 1500,
          incerteza_referencia: 1.0,
          k_referencia: 2,
          resolucao: 1,
          deriva_padrao: 0,
          u_resolucao_referencia: 0,
          leitura_1: 1502,
          leitura_2: 1501,
          leitura_3: 1503,
        },
      ],
    },
    expected: {
      measurementModels: {
        erro_rotacao: {
          estimate: [2],
          standardUncertainty: [0.816496580927726],
          effectiveDegreesOfFreedom: ["8"],
          coverageFactor: ["2.366419499743068"],
          expandedUncertainty: ["1.932173430580915"],
        },
      },
    },
  },
  {
    key: "ponto_1500rpm_repeti_domina",
    label: "Ponto de 1500 rpm com U_padrão 0,02 rpm — repetibilidade domina",
    inputs: {
      pontos_rotacao: [
        {
          valor_referencia: 1500,
          incerteza_referencia: 0.02,
          k_referencia: 2,
          resolucao: 0.02,
          deriva_padrao: 0,
          u_resolucao_referencia: 0,
          leitura_1: 1502,
          leitura_2: 1501,
          leitura_3: 1503,
        },
      ],
    },
    expected: {
      measurementModels: {
        erro_rotacao: {
          estimate: [2],
          standardUncertainty: [0.5774657276987671],
          effectiveDegreesOfFreedom: ["2.00160032"],
          coverageFactor: ["4.526550760081991"],
          expandedUncertainty: ["2.613927928636154"],
        },
      },
    },
  },
];

const governance: MetrologyGovernance = {
  summary:
    "Calibração de tacômetro por erro de indicação (rpm) por comparação direta contra uma rotação de referência. RASCUNHO pendente de revisão metrológica: modela repetibilidade, resolução, padrão de referência, deriva/envelhecimento do padrão e resolução de leitura do padrão; contribuições de disciplina (reprodutibilidade, base de tempo, quantização de estroboscópio) são situacionais (ver Componentes omitidos). Não há guia de disciplina dedicado — apenas a EA-4/02 genérica.",
  measurand: "E = leitura média − valor de referência (rpm)",
  model: "gum_measurement_model",
  sources: [
    {
      title: "EA-4/02",
      edition: "M:2022",
      section: "Apêndice E (eq. E.1 + Tabela E.1)",
      url: "https://www.enac.es/documents/7020/635abf3f-262a-4b3b-952f-10336cdfae9e",
    },
  ],
  conformanceNotes: [
    {
      ref: "EA-4/02 M:2022 (soma quadrática)",
      note: "As contribuições são somadas por quadratura (RSS) e a incerteza expandida é U = k·u_c. Este template soma repetibilidade, resolução, padrão de referência, deriva/envelhecimento do padrão e resolução de leitura do padrão nessa forma; o k é calculado, não fixado em 2.",
    },
    {
      ref: "EA-4/02 M:2022 (incerteza do padrão)",
      note: "A contribuição do padrão de referência adota a incerteza-padrão COMO DADA pelo certificado: a incerteza expandida do certificado dividida pelo fator k DESSE certificado. Por isso u_referencia = incerteza_referencia / k_referencia (o k é informado, não presumido).",
    },
    {
      ref: "EA-4/02 M:2022 (resolução)",
      note: "A resolução do instrumento é tratada como distribuição retangular de semi-largura resolução/2, dividida por √3. Por isso u_resolucao = (resolucao/2)/√3.",
    },
    {
      ref: "EA-4/02 M:2022 Apêndice E",
      note: "Um k = 2 fixo exige que nenhum termo Tipo A venha de menos de dez observações. Como o ensaio usa 3 leituras (ν = n−1 = 2), o k é obtido por ν_eff de Welch–Satterthwaite (eq. E.1) e t-Student a 95,45% (Tabela E.1); termos Tipo B têm ν=∞.",
    },
    {
      ref: "EA-4/02 M:2022 (rastreabilidade)",
      note: "A rotação de referência é rastreável ao SI (segundo / hertz) pela cadeia de calibração do padrão, declarada no certificado do padrão; este método não adiciona padrão de tempo/frequência próprio. Não há guia de disciplina dedicado para rotação/frequência: aplica-se a EA-4/02 genérica, que pode precisar de complemento específico do campo.",
    },
    {
      ref: "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
      note: "Regra declarada para os graus de liberdade do fator de abrangência: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de abrangência e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados sob as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
    },
    {
      ref: "EA-4/02 e EURAMET cg-18 (contribuição dominante)",
      note: "Escolha declarada quando uma contribuição retangular, triangular ou em U domina (as demais somam no máximo 0,3 dela): o fator dessa distribuição. A saída tem então essencialmente a distribuição dessa contribuição e o método dos graus de liberdade efetivos não se aplica; k é o fator da distribuição para a probabilidade declarada (1,65 para a retangular a 95 %), e o certificado diz de qual distribuição ele vem. O motor identifica a contribuição dominante; a tela de revisão a mostra. O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as demais contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as demais em 0,3 dela); uma contribuição de poucos graus de liberdade entra ampliada pelo próprio fator de Student.",
    },
  ],
  verificarItems: [
    {
      ref: "EA-4/02 M:2022 (padrão de referência)",
      item: "O valor convencional, a incerteza expandida U e o fator k do padrão de referência são preenchidos automaticamente a partir do padrão de referência selecionado (editável); confira-os contra o certificado do padrão antes de emitir.",
      severity: "action",
      fieldKeys: ["k_referencia", "incerteza_referencia"],
    },
    {
      ref: "EA-4/02 M:2022 (deriva do padrão)",
      item: "O limite de deriva/envelhecimento do padrão de referência (deriva_padrao), a maior variação ± esperada entre calibrações, entra como retangular, u = limite/√3; é preenchido automaticamente a partir do padrão de referência selecionado quando o padrão declara um limite de deriva (editável); 0 na falta de histórico — confira contra o certificado.",
      severity: "action",
      fieldKeys: ["deriva_padrao", "dn_deriva"],
    },
    {
      ref: "EA-4/02 M:2022 (resolução de leitura do padrão)",
      item: "VALOR a informar: incerteza-padrão da resolução de LEITURA do padrão (u_resolucao_referencia), quando a referência é LIDA (estroboscópio/contador) em vez de um valor convencional certificado. Use 0 quando a referência for um set-point certificado; do contrário informe a casa decimal do seu padrão.",
      severity: "action",
      fieldKeys: ["u_resolucao_referencia", "dn_res_ref"],
    },
    {
      ref: "EA-4/02 M:2022 (repetibilidade)",
      item: "Repetibilidade (Tipo A) usa a incerteza-padrão da MÉDIA = s/√n (n=3). Se o resultado se aplicar a uma leitura única em vez da média, usa-se s diretamente — ponto de decisão para revisão.",
      severity: "info",
      fieldKeys: ["n_i"],
    },
    {
      ref: "EA-4/02 M:2022 (sem guia de disciplina)",
      item: "Não há EURAMET cg específico para rotação/frequência — apenas a EA-4/02 genérica. O procedimento de calibração, o método de captação (óptico vs. contato) e a rastreabilidade ao SI (segundo/hertz) devem ser confirmados pelo metrologista; informe o código de procedimento real do laboratório.",
      severity: "action",
      fieldKeys: ["erro_rotacao"],
    },
    {
      ref: "EA-4/02 M:2022 (contribuições de disciplina)",
      item: "As contribuições de disciplina (reprodutibilidade entre montagem/ângulo, base de tempo/gate-time, quantização de estroboscópio) NÃO estão no modelo; some-as quando o uso se enquadrar no caso indicado em Componentes omitidos.",
      severity: "action",
      fieldKeys: ["erro_rotacao"],
    },
  ],
  omittedComponents: [
    {
      ref: "EA-4/02 M:2022 (reprodutibilidade de montagem)",
      component:
        "Reprodutibilidade entre montagem/ângulo de captação — variação ao reposicionar o sensor no eixo entre corridas",
      appliesWhen:
        "uso sujeito a montagem/ângulo de leitura diferentes dos da calibração; some o componente repetindo corridas em posições distintas",
    },
    {
      ref: "EA-4/02 M:2022 (base de tempo)",
      component:
        "Base de tempo / gate-time — janela de contagem do contador de frequência do padrão ou do instrumento",
      appliesWhen:
        "leitura por contagem de pulsos com janela de tempo curta, em que a quantização da base de tempo é relevante face à resolução",
    },
    {
      ref: "EA-4/02 M:2022 (estroboscópio)",
      component:
        "Quantização de estroboscópio — passo de varredura de frequência na captação óptica por estroboscópio",
      appliesWhen:
        "captação óptica por estroboscópio (ao invés de pickup de contato); some o passo de varredura como retangular",
    },
  ],
  workedExample: {
    scenarioKey: "ponto_1500rpm",
    provenance: "independent_reference",
    source:
      "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele",
    expected: {
      "erro_rotacao.estimate": "2",
      "erro_rotacao.standardUncertainty": "0.816496580927726",
      "erro_rotacao.effectiveDegreesOfFreedom": "8",
      "erro_rotacao.coverageFactor": "2.366419499743068",
      "erro_rotacao.expandedUncertainty": "1.932173430580915",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const frequencyIndicationTemplate = defineTemplate({
  key: "frequency-indication",
  templateVersion: 8,
  discipline: "frequency",
  citations: ["EA-4/02 M:2022"],
  assetTypeSlug: TACHOMETER_ASSET_TYPE_SLUG,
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
  translations: frequencyIndicationTranslations,
});
