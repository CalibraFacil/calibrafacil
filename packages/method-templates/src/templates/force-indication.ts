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

const dataFields = [
  {
    key: "pontos_forca",
    pointColumn: "valor_referencia",
    label: "Pontos de calibração de força",
    type: "table",
    required: true,
    columns: forceColumns,
  },
];

const formulas = [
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
    outputKey: "var_repetibilidade",
    label: "Variância de repetibilidade (Tipo A)",
    expression:
      "((leitura_1 - media) ^ 2 + (leitura_2 - media) ^ 2 + (leitura_3 - media) ^ 2) / 6",
    scope: ROW_SCOPE,
    unit: "N²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "var_combinada",
    label: "Variância combinada",
    expression:
      "var_repetibilidade + (resolucao ^ 2) / 6 + (incerteza_referencia / k_referencia) ^ 2 + u_deriva ^ 2 + u_temperatura ^ 2",
    scope: ROW_SCOPE,
    unit: "N²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "u_combinada",
    label: "Incerteza-padrão combinada",
    expression: "sqrt(var_combinada)",
    scope: ROW_SCOPE,
    unit: "N",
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
    unit: "N",
    reporting: {
      includeInCertificate: true,
      role: "expanded_uncertainty",
      group: "calibration_result",
    },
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
        "A incerteza expandida é U = k·u_c, com o fator de abrangência k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t-Student para uma probabilidade de abrangência de aproximadamente 95,45% (EA-4/02 Apêndice E). Como o ensaio usa 3 leituras (menos de 10 observações), um k = 2 fixo não é aplicável (EA-4/02 §5.3): k tende a 2 quando os termos Tipo B predominam e aumenta quando a repetibilidade predomina.",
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

const forceProductDefinition: TemplateProductDefinition = {
  assetTypeSlug: FORCE_ASSET_TYPE_SLUG,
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
      assetTypeId: FORCE_ASSET_TYPE_SLUG,
      dataFields,
      formulas,
      coverage: { kind: "probability", probability: "0.9545" },
      validations: [],
      metadata: {
        validationStatus: "pending_revalidation",
        source: "method-templates:force-indication",
      },
    },
    args,
  );
}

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
      formulas: {
        erro: [0.2],
        u_repetibilidade: [0.05773502691896258],
        u_resolucao: ["0.0408248290463863"],
        u_referencia: [0.25],
        u_combinada: [0.2598076211353316],
        veff: ["820.125"],
        fator_k: ["2.003055793866822"],
        u_expandida: ["0.5204091608058821"],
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
      formulas: {
        erro: [0.2],
        u_repetibilidade: [0.05773502691896258],
        u_resolucao: ["0.000408248290463863"],
        u_referencia: [0.005],
        u_combinada: [0.05795256681114306],
        veff: [2.030314005],
        fator_k: ["4.526550760081991"],
        u_expandida: ["0.262325235347682"],
      },
    },
  },
];

const governance: MetrologyGovernance = {
  summary:
    "Calibração de força por erro de indicação (dinamômetro / célula de carga) por comparação direta contra uma força de referência. RASCUNHO pendente de revisão metrológica: modela repetibilidade, resolução (no zero e na carga), padrão de referência, deriva e temperatura; demais contribuições da cg-04 são situacionais (ver Componentes omitidos).",
  measurand: "E = leitura média − força de referência",
  model: "formulas",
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
  ],
  verificarItems: [
    {
      ref: "cg-04 v3.0 (w_drift)",
      item: "VALOR a informar: incerteza-padrão da deriva de sensibilidade (u_deriva). Retangular, ± a maior variação entre calibrações adjacentes dividida por √3. Use 0 só se não houver histórico de deriva; do contrário informe o valor do seu instrumento.",
      severity: "action",
      fieldKeys: ["u_deriva"],
    },
    {
      ref: "cg-04 v3.0 eq. (29) (w_TCS)",
      item: "VALOR a informar: incerteza-padrão por efeito de temperatura na sensibilidade (u_temperatura), eq. 29, retangular. Use 0 quando o uso for na temperatura de calibração; fora dela, informe o valor pelo coeficiente TCS do seu sensor.",
      severity: "action",
      fieldKeys: ["u_temperatura"],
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
      fieldKeys: ["u_repetibilidade", "desvio_padrao"],
    },
    {
      ref: "cg-04 v3.0 (contribuições situacionais)",
      item: "As contribuições situacionais da cg-04 (reversibilidade, carregamento de extremidade, parasitas/reprodutibilidade, perfil tempo-carga, aproximações à interpolação, indicador substituto, força dinâmica, eletromagnéticas) NÃO estão no modelo; some-as quando o uso se enquadrar no caso indicado em Componentes omitidos.",
      severity: "action",
      fieldKeys: ["u_combinada"],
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
      erro: "0.2",
      u_combinada: "0.2598076211353316",
      fator_k: "2.003055793866822",
      u_expandida: "0.5204091608058821",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const forceIndicationTemplate: TemplateModule = {
  key: "force-indication",
  templateVersion: 4,
  discipline: "force",
  defaultName: METHOD_NAME,
  defaultAccreditedScope: false,
  citations: ["EURAMET cg-04 v3.0", "EA-4/02 M:2022"],
  buildDraft,
  productDefinition: forceProductDefinition,
  previewScenarios,
  governance,
};
