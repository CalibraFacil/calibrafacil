import type { MethodPreviewScenario } from "@calibra-facil/method-definition";

import { defineTemplate } from "../define-template";
import { electricalIndicationTranslations } from "../translations/electrical-indication";
import type { MetrologyGovernance } from "../types";

const METHOD_NAME =
  "Calibração de Multímetro (Tensão DC) por Erro de Indicação";
const DMM_ASSET_TYPE_SLUG = "multimetro-digital";
const methodDescription =
  "Calibração de multímetros digitais em tensão contínua (DC) por comparação direta da indicação contra uma fonte/calibrador de referência. Erro de indicação E = leitura média − valor aplicado (EA-4/02, eq. S9.1); incerteza por soma quadrática de repetibilidade/instabilidade de curto prazo (Tipo A), resolução (retangular, ½·resolução/√3, EA-4/02) e do padrão (U expandida do certificado dividida pelo k do próprio certificado, EA-4/02). O fator de abrangência k vem da distribuição t de Student com os graus de liberdade efetivos (Welch–Satterthwaite) para aproximadamente 95,45 %, como recomenda a cg-15 v3.0: com 3 leituras a repetibilidade é uma avaliação do Tipo A com menos de dez observações, e um k = 2 fixo pode dar uma probabilidade de abrangência menor que 95 % (EA-4/02). DC apenas; AC adiado. Rascunho pendente de revisão metrológica.";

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
    role: "reading",
    label: "Leitura 1",
    type: "number",
    unit: "V",
    quantityKind: "indication",
  },
  {
    key: "leitura_2",
    role: "reading",
    label: "Leitura 2",
    type: "number",
    unit: "V",
    quantityKind: "indication",
  },
  {
    key: "leitura_3",
    role: "reading",
    label: "Leitura 3",
    type: "number",
    unit: "V",
    quantityKind: "indication",
  },
];

const dataFields = [
  {
    key: "pontos_tensao",
    tableRole: "calibration_points",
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
    outputKey: "var_repetibilidade",
    label: "Variância de repetibilidade (Tipo A)",
    expression:
      "((leitura_1 - media) ^ 2 + (leitura_2 - media) ^ 2 + (leitura_3 - media) ^ 2) / 6",
    scope: ROW_SCOPE,
    unit: "V²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "var_combinada",
    label: "Variância combinada",
    expression:
      "var_repetibilidade + (resolucao ^ 2) / 12 + (incerteza_referencia / k_referencia) ^ 2",
    scope: ROW_SCOPE,
    unit: "V²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "u_combinada",
    label: "Incerteza-padrão combinada",
    expression: "sqrt(var_combinada)",
    scope: ROW_SCOPE,
    unit: "V",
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
  referenceStandards: ["EURAMET cg-15 v3.0", "EA-4/02 M:2022"],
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
          definition:
            "Incerteza expandida (U = k·u_c), com k informado junto ao resultado.",
        },
      ],
    },
    {
      kind: "paragraphs",
      title: "INCERTEZA DE MEDIÇÃO",
      paragraphs: [
        "A incerteza-padrão combinada foi determinada conforme a EA-4/02, por soma quadrática das contribuições de repetibilidade/instabilidade de curto prazo, resolução (componente retangular de meia-largura ½·resolução, EA-4/02 §S9.7) e do padrão de referência (EA-4/02 §S9.6); as três contribuições reportadas seguem a cg-15 v3.0 §5.2.3.1.",
        "O fator de abrangência k é o da distribuição t de Student com os graus de liberdade efetivos ν(eff) da incerteza-padrão combinada (fórmula de Welch–Satterthwaite, EA-4/02 Apêndice E), para uma probabilidade de abrangência de aproximadamente 95 %, como recomenda a cg-15 v3.0 §5.2.3.4 (Nota). Com 3 leituras, a repetibilidade é uma avaliação do Tipo A baseada em menos de dez observações, e o critério de confiabilidade da EA-4/02 §5.3 para k = 2 não é satisfeito: quando a repetibilidade pesa no orçamento, k = 2 daria uma probabilidade de abrangência menor que 95 % (EA-4/02 §5.4).",
        "Quando a resolução domina, a distribuição resultante é essencialmente retangular e o fator de 95 % fica entre 1,65 e 2 (cg-15 v3.0 §5.2.3.4, Nota; EA-4/02 §S9.12 reporta k = 1,65 no exemplo de 100 V). Este método não reduz k abaixo do da distribuição t: o k reportado é conservador nesse caso.",
        "Aplica-se somente a tensão DC; AC adiado. Contribuições situacionais (deriva, offset/não-linearidade/ganho, temperatura ambiente e tensão de rede do calibrador — EA-4/02 §S9.8; EMF térmica — cg-15 v3.0 §3.4.2.1) são incluídas pelo laboratório quando aplicáveis (ver a lista “Componentes omitidos” do método).",
      ],
    },
    {
      kind: "bullets",
      items: [
        "Os resultados referem-se exclusivamente ao instrumento calibrado, no momento da calibração (cg-15 v3.0 §5.2.4.1).",
        "Este certificado não tem valor para fins de metrologia legal.",
      ],
    },
  ],
};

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
        veff: ["800"],
        fator_k: ["2.003132244597134"],
        u_expandida: ["0.005172065215717188"],
      },
    },
  },
  {
    key: "ponto_10V_repeti_domina",
    label:
      "Ponto de 10 V DC com a repetibilidade dominante: U_padrão 0,2 mV (k=2), resolução 0,01 mV",
    inputs: {
      pontos_tensao: [
        {
          valor_referencia: 10,
          incerteza_referencia: 0.0002,
          k_referencia: 2,
          resolucao: 0.00001,
          leitura_1: 10.002,
          leitura_2: 10.001,
          leitura_3: 10.003,
        },
      ],
    },
    expected: {
      formulas: {
        veff: ["2.12190300125"],
        fator_k: ["4.526550760081991"],
        u_expandida: ["0.002652348888479254"],
      },
    },
  },
];

const governance: MetrologyGovernance = {
  summary:
    "Calibração de multímetro digital em tensão DC por erro de indicação. RASCUNHO pendente de revisão metrológica: soma por quadratura (RSS) de repetibilidade/instabilidade (Tipo A), resolução (retangular ½·resolução/√3, EA-4/02) e do padrão (U do certificado ÷ o k do próprio certificado, EA-4/02). O fator k vem da distribuição t com os graus de liberdade efetivos (Welch–Satterthwaite), como recomenda a cg-15 v3.0: com 3 leituras, um k = 2 fixo pode subestimar U quando a repetibilidade pesa.",
  measurand: "E = leitura média − valor aplicado (EA-4/02, eq. S9.1)",
  model: "formulas",
  sources: [
    {
      title: "EURAMET cg-15",
      edition: "v3.0 (02/2015)",
      section: "NOTA sobre a resolução do DMM e o fator de abrangência",
      url: "https://www.euramet.org/Media/docs/Publications/calguides/I-CAL-GUI-015_Calibration_Guide_No._15_web.pdf",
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
      note: "A cg-15 v3.0 situa o fator de 95 % entre 1,65 (parcela retangular domina) e 2 (parcela normal domina), afirma não haver fórmula fechada para k e RECOMENDA escolher k da distribuição t com os graus de liberdade efetivos ν_eff. A EA-4/02 só admite k = 2 fixo quando nenhuma contribuição vem de uma avaliação do Tipo A com menos de dez observações; aqui são 3 leituras. Daí k = t(ν_eff) por Welch–Satterthwaite, o mesmo caminho de força/frequência/pesagem.",
    },
    {
      ref: "cg-15 (declaração da incerteza)",
      note: "Frase de declaração padrão da incerteza expandida: U é a incerteza-padrão multiplicada pelo fator de abrangência k, de tal forma que a probabilidade de abrangência corresponda a aproximadamente 95 %.",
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
      item: "DECISÃO citada (não pendência): k vem da distribuição t com ν_eff, como recomenda a cg-15 v3.0. Quando a resolução domina, a distribuição é essencialmente retangular e o fator de 95 % seria menor (a EA-4/02 reporta k = 1,65 no exemplo de 100 V): o k de t é conservador nesse caso. Um k menor exige a distribuição real da saída (Monte Carlo), que o produto ainda não oferece.",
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
      veff: "800",
      fator_k: "2.003132244597134",
      u_expandida: "0.005172065215717188",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const electricalIndicationTemplate = defineTemplate({
  key: "electrical-indication",
  templateVersion: 5,
  discipline: "voltage",
  defaultAccreditedScope: false,
  citations: ["EURAMET cg-15 v3.0", "EA-4/02 M:2022"],
  assetTypeSlug: DMM_ASSET_TYPE_SLUG,
  source: {
    name: METHOD_NAME,
    description: methodDescription,
    dataFields,
    formulas,
    coverage: { kind: "probability", probability: "0.9545" },
    certificateContent,
    previewScenarios,
    governance,
  },
  translations: electricalIndicationTranslations,
});
