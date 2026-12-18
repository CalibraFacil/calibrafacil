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

const METHOD_NAME =
  "Calibração de Multímetro (Tensão DC) por Erro de Indicação";
const DMM_ASSET_TYPE_SLUG = "multimetro-digital";
const methodDescription =
  "Calibração de multímetros digitais em tensão contínua (DC) por comparação direta da indicação contra uma fonte/calibrador de referência. Erro de indicação E = leitura média − valor aplicado (EA-4/02, eq. S9.1); incerteza por soma quadrática de repetibilidade/instabilidade de curto prazo (Tipo A), resolução (retangular, ½·resolução/√3, EA-4/02) e do padrão (U expandida do certificado dividida pelo k do próprio certificado, EA-4/02). Para um DMM de baixa resolução o orçamento é dominado pela resolução (essencialmente retangular): o método dos graus de liberdade efetivos do Anexo E NÃO se aplica (EA-4/02) e adota-se o fator k=2 recomendado pela cg-15. DC apenas; AC adiado. Rascunho pendente de revisão metrológica.";

const ROW_SCOPE = { kind: "table_row", tableKey: "pontos_tensao" } as const;

const voltageColumns = [
  {
    key: "valor_referencia",
    label: "Tensão aplicada de referência (valor convencional)",
    type: "number",
    unit: "V",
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
    unit: "V",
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
    unit: "V",
    quantityKind: "resolution",
  },
  {
    key: "leitura_1",
    label: "Leitura 1",
    type: "number",
    unit: "V",
    quantityKind: "indication",
  },
  {
    key: "leitura_2",
    label: "Leitura 2",
    type: "number",
    unit: "V",
    quantityKind: "indication",
  },
  {
    key: "leitura_3",
    label: "Leitura 3",
    type: "number",
    unit: "V",
    quantityKind: "indication",
  },
];

const dataFields = [
  {
    key: "pontos_tensao",
    pointColumn: "valor_referencia",
    label: "Pontos de calibração de tensão DC",
    type: "table",
    required: true,
    columns: voltageColumns,
  },
];

const formulas = [
  {
    outputKey: "media",
    label: "Indicação média",
    expression: "(leitura_1 + leitura_2 + leitura_3) / 3",
    scope: ROW_SCOPE,
    unit: "V",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "erro",
    label: "Erro de indicação (E)",
    expression: "media - valor_referencia",
    scope: ROW_SCOPE,
    unit: "V",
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
    unit: "V",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_repetibilidade",
    label: "Incerteza de repetibilidade (Tipo A)",
    expression: "desvio_padrao / sqrt(3)",
    scope: ROW_SCOPE,
    unit: "V",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_resolucao",
    label: "Incerteza da resolução",
    expression: "(resolucao / 2) / sqrt(3)",
    scope: ROW_SCOPE,
    unit: "V",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_referencia",
    label: "Incerteza do padrão de referência",
    expression: "incerteza_referencia / k_referencia",
    scope: ROW_SCOPE,
    unit: "V",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_combinada",
    label: "Incerteza-padrão combinada",
    expression:
      "sqrt(u_repetibilidade ^ 2 + u_resolucao ^ 2 + u_referencia ^ 2)",
    scope: ROW_SCOPE,
    unit: "V",
    reporting: {
      role: "combined_standard_uncertainty",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "u_expandida",
    label: "Incerteza expandida (U)",
    expression: "coverage_factor * u_combinada",
    scope: ROW_SCOPE,
    unit: "V",
    reporting: {
      includeInCertificate: true,
      role: "expanded_uncertainty",
      group: "calibration_result",
    },
  },
];

const certificateContent = {
  procedureCode: "—",
  referenceStandards: ["EURAMET cg-15 v2.0", "EA-4/02 M:2022"],
  certifiedValuesDisplay: "hidden",
  uncertaintyBudgetDisplay: "full",
  sections: [
    {
      kind: "paragraphs",
      title: "MÉTODO",
      paragraphs: [
        "A calibração é realizada por comparação direta entre a tensão DC aplicada de referência (fonte/calibrador) e a indicação do multímetro. O erro de indicação é E = leitura média − valor aplicado (EA-4/02 §S9.3, eq. S9.1).",
      ],
    },
    {
      kind: "definition_list",
      title: "CONVENÇÕES",
      items: [
        {
          term: "VC",
          definition: "Valor convencional da tensão aplicada de referência.",
        },
        { term: "E", definition: "Erro de indicação (indicação − VC)." },
        {
          term: "U",
          definition: "Incerteza expandida (U = k·u_c), com k = 2.",
        },
      ],
    },
    {
      kind: "paragraphs",
      title: "INCERTEZA DE MEDIÇÃO",
      paragraphs: [
        "A incerteza-padrão combinada foi determinada conforme a EA-4/02, por soma quadrática das contribuições de repetibilidade/instabilidade de curto prazo, resolução (componente retangular de meia-largura ½·resolução, EA-4/02 §S9.7) e do padrão de referência (EA-4/02 §S9.6); as três contribuições reportadas seguem a cg-15 §5.1.5.1.",
        "Para um multímetro de baixa resolução, o orçamento é dominado pela resolução e a distribuição resultante é essencialmente retangular. Nesse caso, o método dos graus de liberdade efetivos do Anexo E da EA-4/02 não se aplica (EA-4/02 §S9.11). A incerteza expandida é declarada como a incerteza-padrão multiplicada por um fator de abrangência k = 2, correspondendo a uma probabilidade de abrangência de pelo menos 95% — o fator recomendado de forma geral pela cg-15 §5.1.5.4, que situa k entre 1,65 (quando a parcela retangular domina) e 2 (quando a parcela normal domina) e indica não existir fórmula fechada para k.",
        "Observação: para o exemplo específico de 100 V da EA-4/02 §S9.12, dominado pela resolução, o guia reporta k = 1,65 (distribuição retangular). Este método adota k = 2 conforme a recomendação geral da cg-15 §5.1.5.4 — ponto a confirmar pelo metrologista para cada faixa de uso.",
        "Aplica-se somente a tensão DC; AC adiado. Contribuições situacionais (deriva, offset/não-linearidade/ganho, temperatura ambiente e tensão de rede do calibrador — EA-4/02 §S9.8; EMF térmica — cg-15 §3.4.6.1) são incluídas pelo laboratório quando aplicáveis (ver a lista “Componentes omitidos” do método).",
      ],
    },
    {
      kind: "bullets",
      items: [
        "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração (cg-15 §5.1.6.1).",
        "Este certificado não tem valor para fins de metrologia legal.",
      ],
    },
  ],
};

const electricalProductDefinition: TemplateProductDefinition = {
  assetTypeSlug: DMM_ASSET_TYPE_SLUG,
  name: METHOD_NAME,
  description: methodDescription,
  dataFields: MethodInputFieldSchema.array().parse(dataFields),
  variableBindings: [],
  formulas: MethodFormulaSchema.array().parse(formulas),
  measurementModels: [],
  coverage: { kind: "factor", factor: "2" },
  validations: [],
  uncertaintyParams: [],
  certificateContent: MethodCertificateContentSchema.parse(certificateContent),
};

function buildDraft(args: BuildDraftArgs = {}): MethodDraft {
  return buildDraftFromProduct(
    {
      name: METHOD_NAME,
      description: methodDescription,
      assetTypeId: DMM_ASSET_TYPE_SLUG,
      dataFields,
      formulas,
      coverage: { kind: "factor", factor: "2" },
      validations: [],
      metadata: {
        validationStatus: "pending_revalidation",
        source: "method-templates:electrical-indication",
      },
    },
    args,
  );
}

const previewScenarios: readonly MethodPreviewScenario[] = [
  {
    key: "ponto_10V",
    label: "Ponto de 10 V DC, U_padrão 5 mV (k=2), resolução 1 mV",
    inputs: {
      pontos_tensao: [
        {
          valor_referencia: 10,
          incerteza_referencia: 0.005,
          k_referencia: 2,
          resolucao: 0.001,
          leitura_1: 10.002,
          leitura_2: 10.001,
          leitura_3: 10.003,
        },
      ],
    },
    expected: {
      formulas: {
        erro: [0.002],
        u_repetibilidade: [0.0005773502691896258],
        u_resolucao: [0.0002886751345948129],
        u_referencia: [0.0025],
        u_combinada: [0.0025819888974716113],
        u_expandida: [0.0051639777949432225],
      },
    },
  },
];

const governance: MetrologyGovernance = {
  summary:
    "Calibração de multímetro digital em tensão DC por erro de indicação. RASCUNHO pendente de revisão metrológica: soma por quadratura (RSS) de repetibilidade/instabilidade (Tipo A), resolução (retangular ½·resolução/√3, EA-4/02) e do padrão (U do certificado ÷ o k do próprio certificado, EA-4/02). Por ser dominado pela resolução (essencialmente retangular), o Anexo E da EA-4/02 não se aplica e adota-se o fator k=2 recomendado pela cg-15.",
  measurand: "E = leitura média − valor aplicado (EA-4/02, eq. S9.1)",
  model: "formulas",
  sources: [
    {
      title: "EURAMET cg-15",
      edition: "v2.0 (03/2011)",
      section: "NOTA sobre o fator k para DMM de baixa resolução",
      url: "https://www.euramet.org/Media/docs/Publications/calguides/EURAMET_cg-15__v_2.0_Guidelines_Calibration_Digital_Multimeters.pdf",
    },
    {
      title: "EA-4/02",
      edition: "M:2022",
      section: "Suplemento 2",
      url: "https://www.enac.es/documents/7020/635abf3f-262a-4b3b-952f-10336cdfae9e",
    },
  ],
  conformanceNotes: [
    {
      ref: "EA-4/02 M:2022 eq. (S9.1)",
      note: "O modelo de erro de indicação E = leitura − valor aplicado segue a eq. (S9.1): E_X = Vi_X − V_S (+ correções). A cg-15 traz apenas os títulos das colunas do certificado, não o modelo.",
    },
    {
      ref: "cg-15 (parcelas da incerteza)",
      note: "A incerteza reportada leva em conta a resolução e a instabilidade de curto prazo do instrumento, por soma quadrática à parcela do padrão (calibração). São as três parcelas modeladas aqui.",
    },
    {
      ref: "EA-4/02 M:2022 (resolução)",
      note: "A correção de resolução tem limites de ½ do dígito menos significativo (½·resolução) ⇒ parcela RETANGULAR u = (resolução/2)/√3. (A NOTA da cg-15 trata do fator de abrangência, não do divisor de resolução.)",
    },
    {
      ref: "EA-4/02 M:2022 (incerteza do calibrador)",
      note: "O certificado do calibrador declara seu PRÓPRIO fator de abrangência (k=2 no exemplo da EA-4/02). Por isso u_referencia = incerteza_referencia / k_referencia — o k é informado, não fixado em 2.",
    },
    {
      ref: "cg-15 + EA-4/02 (fator k)",
      note: "Para um DMM de baixa resolução o orçamento é dominado pela resolução: a distribuição resultante é essencialmente retangular, então o método dos graus de liberdade efetivos do Anexo E NÃO se aplica (EA-4/02). A cg-15 situa o fator de 95% entre 1,65 (parcela retangular domina) e 2 (parcela normal domina), afirma não haver fórmula fechada para k e RECOMENDA k=2 no geral. Daí U = 2·u_c — decisão citada, não o caminho do Apêndice E usado por força/frequência/pesagem.",
    },
    {
      ref: "cg-15 (declaração da incerteza)",
      note: "Frase de declaração padrão da incerteza expandida: U é a incerteza-padrão multiplicada por k = 2 (≈95%).",
    },
  ],
  verificarItems: [
    {
      ref: "cg-15 Tabelas 1–2",
      item: "ESCOPO: apenas tensão DC (a cg-15 também cobre corrente DC, resistência e tensão/corrente AC — Tabelas 1–2). AC ADIADO para a v1. Corrente DC e resistência usam o mesmo modelo de erro de indicação + RSS com suas próprias unidades (templates separados, a adicionar após revisão).",
      severity: "info",
    },
    {
      ref: "EA-4/02 M:2022 (incerteza do calibrador)",
      item: "A incerteza EXPANDIDA U do certificado do calibrador (incerteza_referencia) é preenchida automaticamente a partir do padrão de referência selecionado (editável) e reduzida abaixo à incerteza-padrão pelo k do próprio certificado; confira contra o certificado.",
      severity: "action",
      fieldKeys: ["incerteza_referencia"],
    },
    {
      ref: "cg-15 (instabilidade de curto prazo)",
      item: "3 leituras repetidas; média aritmética. A cg-15 trata a instabilidade de curto prazo da leitura como parcela do orçamento.",
      severity: "info",
      fieldKeys: ["leitura_1", "leitura_2", "leitura_3", "media"],
    },
    {
      item: "n=3 fixo para corresponder às 3 colunas de leitura.",
      severity: "info",
      fieldKeys: ["leitura_1", "leitura_2", "leitura_3", "desvio_padrao"],
    },
    {
      item: "Incerteza-padrão da MÉDIA = s/√n (n=3). Se o resultado reportado se referir a uma leitura única, a EA-4/02 usaria s diretamente.",
      severity: "action",
      fieldKeys: ["u_repetibilidade", "desvio_padrao"],
    },
    {
      ref: "EA-4/02 M:2022 (padrão de referência)",
      item: "O valor convencional, a incerteza expandida U e o fator k do calibrador/padrão de referência são preenchidos automaticamente a partir do padrão de referência selecionado (editável); confira-os contra o certificado do calibrador antes de emitir.",
      severity: "action",
      fieldKeys: ["k_referencia", "incerteza_referencia"],
    },
    {
      ref: "EA-4/02 M:2022 + cg-15 (contribuições situacionais)",
      item: "Some parcelas situacionais quando o arranjo exigir: as correções do calibrador da EA-4/02 (deriva desde a última calibração, offset/não-linearidade/ganho, temperatura ambiente, tensão de rede, carregamento de entrada) e a EMF térmica (zero não anulado, cg-15). Não modeladas — ver Componentes omitidos.",
      severity: "action",
      fieldKeys: ["u_combinada"],
    },
    {
      ref: "cg-15 + EA-4/02 (fator k)",
      item: "DECISÃO citada (não pendência): para DMM de baixa resolução o orçamento é dominado pela resolução (essencialmente retangular) — Anexo E da EA-4/02 não se aplica e a cg-15 recomenda k=2 no geral. Para o exemplo de 100 V a EA-4/02 reporta k=1,65 (retangular puro); confirme por faixa de uso se a parcela de resolução de fato domina antes de fixar k=2.",
      severity: "action",
      fieldKeys: ["u_expandida", "u_combinada"],
    },
  ],
  omittedComponents: [
    {
      ref: "EA-4/02 M:2022 (deriva do calibrador)",
      component:
        "Deriva do calibrador desde a última calibração — parcela retangular da correção δV_S (não modelada; magnitude é entrada do laboratório).",
      appliesWhen:
        "calibrador fora da janela de calibração ou com histórico de deriva relevante",
    },
    {
      ref: "EA-4/02 M:2022 (offset, não-linearidade e ganho)",
      component:
        "Efeito de offset, não-linearidade e diferenças de ganho do calibrador — parcela retangular da correção δV_S.",
      appliesWhen:
        "uso fora das condições da especificação de exatidão do calibrador, ou ponto distante dos pontos de ajuste",
    },
    {
      ref: "EA-4/02 M:2022 (temperatura ambiente)",
      component:
        "Desvio de temperatura ambiente fora da faixa especificada do calibrador — parcela retangular da correção δV_S.",
      appliesWhen:
        "temperatura ambiente fora da faixa da especificação do calibrador (p.ex. 18 °C a 23 °C)",
    },
    {
      ref: "EA-4/02 M:2022 (tensão de rede)",
      component:
        "Desvio da tensão de rede que alimenta o calibrador fora da faixa especificada — parcela retangular da correção δV_S.",
      appliesWhen:
        "tensão de rede fora da faixa da especificação do calibrador (p.ex. 210 V a 250 V)",
    },
    {
      ref: "EA-4/02 M:2022 (carregamento de entrada)",
      component:
        "Efeito de carregamento de entrada devido à resistência de entrada finita do DMM — parcela da correção δV_S.",
      appliesWhen:
        "resistência de carga nos terminais do calibrador abaixo do mínimo especificado (p.ex. < 100 kΩ)",
    },
    {
      ref: "cg-15 (EMF térmica)",
      component: "Força eletromotriz (EMF) térmica — zero não anulado.",
      appliesWhen: "zero não anulado conforme cg-15",
    },
    {
      ref: "cg-15 Tabelas 1–2",
      component:
        "Tensão/corrente AC, reatância e fase — método apenas DC; AC adiado para a v1.",
      appliesWhen: "calibração em corrente/tensão alternada (AC)",
    },
  ],
  workedExample: {
    scenarioKey: "ponto_10V",
    provenance: "independent_reference",
    source:
      "Recalculado de forma independente: packages/method-templates/reference/independent-reference.py (frações exatas e mpmath, sem código do produto) a partir das fórmulas e das entradas do exemplo; o teste confere cada número declarado com ele",
    expected: {
      erro: "0.002",
      u_combinada: "0.0025819888974716113",
      u_expandida: "0.0051639777949432225",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const electricalIndicationTemplate: TemplateModule = {
  key: "electrical-indication",
  templateVersion: 4,
  discipline: "voltage",
  defaultName: METHOD_NAME,
  defaultAccreditedScope: false,
  citations: ["EURAMET cg-15 v2.0", "EA-4/02 M:2022"],
  buildDraft,
  productDefinition: electricalProductDefinition,
  previewScenarios,
  governance,
};
