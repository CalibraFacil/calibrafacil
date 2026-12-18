import type {
  MethodDraft,
  MethodPreviewScenario,
} from "@calibra-facil/method-definition";
import {
  MethodCertificateContentSchema,
  MethodFormulaSchema,
  MethodInputFieldSchema,
} from "@calibra-facil/schemas";

import { buildDraftFromProduct } from "../product-to-draft";
import type {
  BuildDraftArgs,
  MetrologyGovernance,
  TemplateModule,
  TemplateProductDefinition,
} from "../types";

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
        drift: "u_deriva_padrao",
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
    key: "u_deriva_padrao",
    label: "Incerteza de deriva/envelhecimento do padrão",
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
    label: "Leitura 1",
    type: "number",
    unit: "rpm",
    quantityKind: "indication",
  },
  {
    key: "leitura_2",
    label: "Leitura 2",
    type: "number",
    unit: "rpm",
    quantityKind: "indication",
  },
  {
    key: "leitura_3",
    label: "Leitura 3",
    type: "number",
    unit: "rpm",
    quantityKind: "indication",
  },
];

const dataFields = [
  {
    key: "pontos_rotacao",
    pointColumn: "valor_referencia",
    label: "Pontos de calibração de rotação",
    type: "table",
    required: true,
    columns: tachometerColumns,
  },
];

const formulas = [
  {
    outputKey: "media",
    label: "Indicação média",
    expression: "(leitura_1 + leitura_2 + leitura_3) / 3",
    scope: ROW_SCOPE,
    unit: "rpm",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "erro",
    label: "Erro de indicação (E)",
    expression: "media - valor_referencia",
    scope: ROW_SCOPE,
    unit: "rpm",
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
    unit: "rpm",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_repetibilidade",
    label: "Incerteza de repetibilidade (Tipo A)",
    expression: "desvio_padrao / sqrt(3)",
    scope: ROW_SCOPE,
    unit: "rpm",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_resolucao",
    label: "Incerteza da resolução",
    expression: "(resolucao / 2) / sqrt(3)",
    scope: ROW_SCOPE,
    unit: "rpm",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_referencia",
    label: "Incerteza do padrão de referência",
    expression: "incerteza_referencia / k_referencia",
    scope: ROW_SCOPE,
    unit: "rpm",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "var_repetibilidade",
    label: "Variância de repetibilidade (Tipo A)",
    expression:
      "((leitura_1 - media) ^ 2 + (leitura_2 - media) ^ 2 + (leitura_3 - media) ^ 2) / 6",
    scope: ROW_SCOPE,
    unit: "rpm²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "var_combinada",
    label: "Variância combinada",
    expression:
      "var_repetibilidade + (resolucao ^ 2) / 12 + (incerteza_referencia / k_referencia) ^ 2 + u_deriva_padrao ^ 2 + u_resolucao_referencia ^ 2",
    scope: ROW_SCOPE,
    unit: "rpm²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "u_combinada",
    label: "Incerteza-padrão combinada",
    expression: "sqrt(var_combinada)",
    scope: ROW_SCOPE,
    unit: "rpm",
    reporting: {
      role: "combined_standard_uncertainty",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "veff",
    label: "Graus de liberdade efetivos (Welch–Satterthwaite)",
    expression:
      "if_zero(var_repetibilidade, 1000000000, (var_combinada ^ 2) / ((var_repetibilidade ^ 2) / 2))",
    scope: ROW_SCOPE,
    reporting: {
      role: "effective_degrees_of_freedom",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "fator_k",
    label: "Fator de abrangência (k)",
    expression:
      "if_zero(var_repetibilidade, normal_coverage_factor, student_t_inverse_2t(1 - coverage_probability, veff))",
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
    unit: "rpm",
    reporting: {
      includeInCertificate: true,
      role: "expanded_uncertainty",
      group: "calibration_result",
    },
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
        "A incerteza expandida é U = k·u_c, com o fator de abrangência k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t-Student para uma probabilidade de abrangência de aproximadamente 95,45% (EA-4/02 Apêndice E). Como o ensaio usa 3 leituras (menos de 10 observações), um k = 2 fixo não é aplicável (EA-4/02 §5.3): k tende a 2 quando os termos Tipo B predominam e aumenta quando a repetibilidade predomina.",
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

const frequencyProductDefinition: TemplateProductDefinition = {
  assetTypeSlug: TACHOMETER_ASSET_TYPE_SLUG,
  name: METHOD_NAME,
  description: methodDescription,
  dataFields: MethodInputFieldSchema.array().parse(dataFields),
  variableBindings: [],
  formulas: MethodFormulaSchema.array().parse(formulas),
  measurementModels: [],
  coverage: { kind: "probability", probability: "0.9545" },
  validations: [],
  uncertaintyParams: [],
  certificateContent: MethodCertificateContentSchema.parse(certificateContent),
};

function buildDraft(args: BuildDraftArgs = {}): MethodDraft {
  return buildDraftFromProduct(
    {
      name: METHOD_NAME,
      description: methodDescription,
      assetTypeId: TACHOMETER_ASSET_TYPE_SLUG,
      dataFields,
      formulas,
      coverage: { kind: "probability", probability: "0.9545" },
      validations: [],
      metadata: {
        validationStatus: "pending_revalidation",
        source: "method-templates:frequency-indication",
      },
    },
    args,
  );
}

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
          u_deriva_padrao: 0,
          u_resolucao_referencia: 0,
          leitura_1: 1502,
          leitura_2: 1501,
          leitura_3: 1503,
        },
      ],
    },
    expected: {
      formulas: {
        erro: [2],
        u_repetibilidade: [0.5773502691896258],
        u_resolucao: [0.2886751345948129],
        u_referencia: [0.5],
        u_combinada: [0.816496580927726],
        veff: ["8"],
        fator_k: ["2.366419499743068"],
        u_expandida: ["1.932173430580915"],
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
          u_deriva_padrao: 0,
          u_resolucao_referencia: 0,
          leitura_1: 1502,
          leitura_2: 1501,
          leitura_3: 1503,
        },
      ],
    },
    expected: {
      formulas: {
        erro: [2],
        u_repetibilidade: [0.5773502691896258],
        u_resolucao: [0.005773502691896258],
        u_referencia: [0.01],
        u_combinada: [0.5774657276987671],
        veff: ["2.00160032"],
        fator_k: ["4.526550760081991"],
        u_expandida: ["2.613927928636154"],
      },
    },
  },
];

const governance = {
  summary:
    "Calibração de tacômetro por erro de indicação (rpm) por comparação direta contra uma rotação de referência. RASCUNHO pendente de revisão metrológica: modela repetibilidade, resolução, padrão de referência, deriva/envelhecimento do padrão e resolução de leitura do padrão; contribuições de disciplina (reprodutibilidade, base de tempo, quantização de estroboscópio) são situacionais (ver Componentes omitidos). Não há guia de disciplina dedicado — apenas a EA-4/02 genérica.",
  measurand: "E = leitura média − valor de referência (rpm)",
  model: "formulas",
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
      item: "A incerteza-padrão da deriva/envelhecimento do padrão de referência (u_deriva_padrao), retangular ± a variação máxima dividida por √3, é preenchida automaticamente a partir do padrão de referência selecionado quando o certificado declara deriva (editável); 0 na falta de histórico — confira contra o certificado.",
      severity: "action",
      fieldKeys: ["u_deriva_padrao"],
    },
    {
      ref: "EA-4/02 M:2022 (resolução de leitura do padrão)",
      item: "VALOR a informar: incerteza-padrão da resolução de LEITURA do padrão (u_resolucao_referencia), quando a referência é LIDA (estroboscópio/contador) em vez de um valor convencional certificado. Use 0 quando a referência for um set-point certificado; do contrário informe a casa decimal do seu padrão.",
      severity: "action",
      fieldKeys: ["u_resolucao_referencia"],
    },
    {
      ref: "EA-4/02 M:2022 (repetibilidade)",
      item: "Repetibilidade (Tipo A) usa a incerteza-padrão da MÉDIA = s/√n (n=3). Se o resultado se aplicar a uma leitura única em vez da média, usa-se s diretamente — ponto de decisão para revisão.",
      severity: "info",
      fieldKeys: ["u_repetibilidade", "desvio_padrao"],
    },
    {
      ref: "EA-4/02 M:2022 (sem guia de disciplina)",
      item: "Não há EURAMET cg específico para rotação/frequência — apenas a EA-4/02 genérica. O procedimento de calibração, o método de captação (óptico vs. contato) e a rastreabilidade ao SI (segundo/hertz) devem ser confirmados pelo metrologista; informe o código de procedimento real do laboratório.",
      severity: "action",
      fieldKeys: ["u_combinada"],
    },
    {
      ref: "EA-4/02 M:2022 (contribuições de disciplina)",
      item: "As contribuições de disciplina (reprodutibilidade entre montagem/ângulo, base de tempo/gate-time, quantização de estroboscópio) NÃO estão no modelo; some-as quando o uso se enquadrar no caso indicado em Componentes omitidos.",
      severity: "action",
      fieldKeys: ["u_combinada"],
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
      erro: "2",
      u_combinada: "0.816496580927726",
      veff: "8",
      fator_k: "2.366419499743068",
      u_expandida: "1.932173430580915",
    },
  },
  reviewStatus: "draft_pending_revalidation",
} satisfies MetrologyGovernance;

export const frequencyIndicationTemplate: TemplateModule = {
  key: "frequency-indication",
  templateVersion: 4,
  discipline: "frequency",
  defaultName: METHOD_NAME,
  defaultAccreditedScope: false,
  citations: ["EA-4/02 M:2022"],
  buildDraft,
  productDefinition: frequencyProductDefinition,
  previewScenarios,
  governance,
};
