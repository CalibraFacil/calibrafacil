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
  TemplateModule,
  TemplateProductDefinition,
} from "../types";

const METHOD_NAME =
  "Calibração de Instrumento de Pesagem Não-Automático (NAWI) por Erro de Indicação";
const BALANCE_ASSET_TYPE_SLUG = "balanca-digital";
const methodDescription =
  "Calibração de instrumentos de pesagem não-automáticos (balanças eletrônicas) por erro de indicação E = indicação − m_ref (massa convencional dos padrões), conforme EURAMET cg-18. Incerteza combinando repetibilidade (Tipo A), arredondamento no zero e na carga, excentricidade, incerteza dos padrões, empuxo do ar e deriva, por soma quadrática; fator de abrangência k por Welch–Satterthwaite + t-Student a 95,45% (Apêndice B3). Convecção adiada ([VERIFICAR]). Rascunho pendente de revisão metrológica.";

const ROW_SCOPE = { kind: "table_row", tableKey: "pontos_pesagem" } as const;

const weighingColumns = [
  {
    key: "carga_nominal",
    label: "Carga nominal do ponto",
    type: "number",
    unit: "g",
    quantityKind: "other",
  },
  {
    key: "m_ref",
    label: "Massa convencional dos padrões (m_ref)",
    type: "number",
    unit: "g",
    quantityKind: "reference",
    role: "standard_value",
    standardValue: {
      matchBy: "nominal",
      targetColumns: {
        value: "m_ref",
        expandedUncertainty: "incerteza_padrao",
        coverageFactor: "k_referencia",
        drift: "u_deriva",
      },
    },
  },
  {
    key: "indicacao",
    label: "Indicação no ensaio de erro (I)",
    type: "number",
    unit: "g",
    quantityKind: "indication",
  },
  {
    key: "incerteza_padrao",
    label: "Incerteza expandida dos padrões (U)",
    type: "number",
    unit: "g",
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
    label: "Resolução / intervalo de escala (d)",
    type: "number",
    unit: "g",
    quantityKind: "resolution",
  },
  {
    key: "rep_1",
    label: "Repetibilidade — leitura 1",
    type: "number",
    unit: "g",
    quantityKind: "indication",
  },
  {
    key: "rep_2",
    label: "Repetibilidade — leitura 2",
    type: "number",
    unit: "g",
    quantityKind: "indication",
  },
  {
    key: "rep_3",
    label: "Repetibilidade — leitura 3",
    type: "number",
    unit: "g",
    quantityKind: "indication",
  },
  {
    key: "rep_4",
    label: "Repetibilidade — leitura 4",
    type: "number",
    unit: "g",
    quantityKind: "indication",
  },
  {
    key: "rep_5",
    label: "Repetibilidade — leitura 5",
    type: "number",
    unit: "g",
    quantityKind: "indication",
  },
  {
    key: "excentricidade_max",
    label: "Maior diferença de excentricidade (|ΔI_ecc|max)",
    type: "number",
    unit: "g",
    quantityKind: "other",
  },
  {
    key: "carga_excentricidade",
    label: "Carga do ensaio de excentricidade (L_ecc)",
    type: "number",
    unit: "g",
    quantityKind: "other",
  },
  {
    key: "u_empuxo",
    label: "Incerteza de empuxo do ar (u(δm_B))",
    type: "number",
    unit: "g",
    quantityKind: "uncertainty",
  },
  {
    key: "u_deriva",
    label: "Incerteza de deriva dos padrões (u(δm_D))",
    type: "number",
    unit: "g",
    quantityKind: "uncertainty",
  },
];

const dataFields = [
  {
    key: "pontos_pesagem",
    pointColumn: "carga_nominal",
    label: "Pontos de calibração de pesagem",
    type: "table",
    required: true,
    columns: weighingColumns,
  },
];

const formulas = [
  {
    outputKey: "media_repetibilidade",
    label: "Média do ensaio de repetibilidade",
    expression: "(rep_1 + rep_2 + rep_3 + rep_4 + rep_5) / 5",
    scope: ROW_SCOPE,
    unit: "g",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "erro",
    label: "Erro de indicação (E)",
    expression: "indicacao - m_ref",
    scope: ROW_SCOPE,
    unit: "g",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "desvio_padrao",
    label: "Desvio-padrão experimental (repetibilidade)",
    expression:
      "sqrt(((rep_1 - media_repetibilidade) ^ 2 + (rep_2 - media_repetibilidade) ^ 2 + (rep_3 - media_repetibilidade) ^ 2 + (rep_4 - media_repetibilidade) ^ 2 + (rep_5 - media_repetibilidade) ^ 2) / 4)",
    scope: ROW_SCOPE,
    unit: "g",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_repetibilidade",
    label: "Incerteza de repetibilidade (Tipo A)",
    expression: "desvio_padrao",
    scope: ROW_SCOPE,
    unit: "g",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "var_res_zero",
    label: "Variância de arredondamento no zero",
    expression: "(resolucao ^ 2) / 12",
    scope: ROW_SCOPE,
    unit: "g²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "u_res_zero",
    label: "Incerteza de arredondamento no zero",
    expression: "sqrt(var_res_zero)",
    scope: ROW_SCOPE,
    unit: "g",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "var_res_carga",
    label: "Variância de arredondamento na carga",
    expression: "(resolucao ^ 2) / 12",
    scope: ROW_SCOPE,
    unit: "g²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "u_res_carga",
    label: "Incerteza de arredondamento na carga",
    expression: "sqrt(var_res_carga)",
    scope: ROW_SCOPE,
    unit: "g",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "var_excentricidade",
    label: "Variância de excentricidade",
    expression:
      "((indicacao * excentricidade_max / (2 * carga_excentricidade)) ^ 2) / 3",
    scope: ROW_SCOPE,
    unit: "g²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "u_excentricidade",
    label: "Incerteza de excentricidade",
    expression: "sqrt(var_excentricidade)",
    scope: ROW_SCOPE,
    unit: "g",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "u_referencia",
    label: "Incerteza dos padrões de referência",
    expression: "incerteza_padrao / k_referencia",
    scope: ROW_SCOPE,
    unit: "g",
    reporting: { role: "uncertainty_component", group: "uncertainty_budget" },
  },
  {
    outputKey: "var_repetibilidade",
    label: "Variância de repetibilidade (Tipo A)",
    expression:
      "((rep_1 - media_repetibilidade) ^ 2 + (rep_2 - media_repetibilidade) ^ 2 + (rep_3 - media_repetibilidade) ^ 2 + (rep_4 - media_repetibilidade) ^ 2 + (rep_5 - media_repetibilidade) ^ 2) / 4",
    scope: ROW_SCOPE,
    unit: "g²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "var_combinada",
    label: "Variância combinada",
    expression:
      "var_repetibilidade + var_res_zero + var_res_carga + var_excentricidade + u_referencia ^ 2 + u_empuxo ^ 2 + u_deriva ^ 2",
    scope: ROW_SCOPE,
    unit: "g²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "u_combinada",
    label: "Incerteza-padrão combinada",
    expression: "sqrt(var_combinada)",
    scope: ROW_SCOPE,
    unit: "g",
    reporting: {
      role: "combined_standard_uncertainty",
      group: "uncertainty_budget",
    },
  },
  {
    outputKey: "veff",
    label: "Graus de liberdade efetivos (Welch–Satterthwaite)",
    expression:
      "if_zero(var_repetibilidade, 1000000000, (var_combinada ^ 2) / ((var_repetibilidade ^ 2) / 4))",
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
    unit: "g",
    reporting: {
      includeInCertificate: true,
      role: "expanded_uncertainty",
      group: "calibration_result",
    },
  },
];

const certificateContent = {
  procedureCode: "[VERIFICAR]",
  referenceStandards: [
    "EURAMET cg-18 v4.0",
    "EA-4/02 M:2022",
    "UKAS LAB 14 ed.8",
  ],
  certifiedValuesDisplay: "hidden",
  uncertaintyBudgetDisplay: "full",
  sections: [
    {
      kind: "paragraphs",
      title: "MÉTODO",
      paragraphs: [
        "A calibração é realizada por comparação entre a massa convencional dos padrões e a indicação do instrumento. O erro de indicação é E = indicação − m_ref (EURAMET cg-18 §7.1-1).",
      ],
    },
    {
      kind: "definition_list",
      title: "CONVENÇÕES",
      items: [
        {
          term: "m_ref",
          definition: "Massa convencional dos padrões de referência.",
        },
        { term: "E", definition: "Erro de indicação (indicação − m_ref)." },
        { term: "d", definition: "Resolução / intervalo de escala." },
        { term: "U", definition: "Incerteza expandida (U = k·u_c)." },
      ],
    },
    {
      kind: "paragraphs",
      title: "INCERTEZA DE MEDIÇÃO",
      paragraphs: [
        "A incerteza-padrão combinada foi determinada conforme a EA-4/02 / cg-18 §7.1.3, combinando por soma quadrática a repetibilidade (Tipo A), o arredondamento no zero e na carga, a excentricidade, a incerteza dos padrões, o empuxo do ar e a deriva.",
        "A incerteza expandida é U = k·u_c, com o fator de abrangência k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t-Student para uma probabilidade de abrangência de aproximadamente 95,45% (cg-18 Apêndice B3). k tende a 2 quando as contribuições Tipo B predominam e aumenta (p.ex. ~2,87 em carga nula) quando a repetibilidade predomina.",
        "[VERIFICAR] A contribuição de convecção (§7.1.2.4) não está incluída (relevante para classe F1 ou superior).",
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

const weighingProductDefinition: TemplateProductDefinition = {
  assetTypeSlug: BALANCE_ASSET_TYPE_SLUG,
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
      assetTypeId: BALANCE_ASSET_TYPE_SLUG,
      dataFields,
      formulas,
      coverage: { kind: "probability", probability: "0.9545" },
      validations: [],
      metadata: {
        validationStatus: "pending_revalidation",
        source: "method-templates:weighing-instrument",
      },
    },
    args,
  );
}

const previewScenarios: readonly MethodPreviewScenario[] = [
  {
    key: "ponto_100g_h1",
    label: "Ponto 100 g (cg-18 Apêndice H1, classe E2, opção 1)",
    inputs: {
      pontos_pesagem: [
        {
          carga_nominal: 100,
          m_ref: 99.9999,
          indicacao: 100.0006,
          incerteza_padrao: 0.00005,
          k_referencia: 2,
          resolucao: 0.0001,
          rep_1: 100.0006,
          rep_2: 100.0003,
          rep_3: 100.0005,
          rep_4: 100.0004,
          rep_5: 100.0005,
          excentricidade_max: 0.0002,
          carga_excentricidade: 100,
          u_empuxo: 0.000889,
          u_deriva: 0.000036,
        },
      ],
    },
    expected: {
      formulas: {
        erro: [0.0007],
        u_repetibilidade: [0.0001140175425099138],
        u_res_zero: [0.00002886751345948129],
        u_excentricidade: [0.00005773537332912409],
        u_referencia: [0.000025],
        u_combinada: ["0.0009001344566230758"],
        veff: [15538.27605641553],
        fator_k: ["2.000163352964666"],
        u_expandida: ["0.001800415952878239"],
      },
    },
  },
];

export const weighingInstrumentTemplate: TemplateModule = {
  key: "weighing-instrument",
  templateVersion: 4,
  discipline: "mass",
  defaultName: METHOD_NAME,
  defaultAccreditedScope: false,
  citations: ["EURAMET cg-18 v4.0", "EA-4/02 M:2022", "UKAS LAB 14 ed.8"],
  governance: {
    summary:
      "Template de massa genérico, fundamentado em guia (EURAMET cg-18): calibração de balança/NAWI por erro de indicação, com o orçamento de incerteza validado contra o exemplo H1 do guia. Rascunho pendente de revisão metrológica.",
    measurand: "E = indicação − m_ref (cg-18)",
    model: "formulas",
    sources: [
      {
        title: "EURAMET cg-18",
        edition: "v4.0",
        url: "https://www.euramet.org/Media/docs/Publications/calguides/I-CAL-GUI-018_Calibration_Guide_No._18_web.pdf",
      },
      {
        title: "EA-4/02",
        edition: "M:2022",
        url: "https://www.enac.es/documents/7020/635abf3f-262a-4b3b-952f-10336cdfae9e",
      },
      {
        title: "UKAS LAB 14",
        edition: "ed.8 (dez/2025)",
        section: "Table 2",
        url: "https://www.ukas.com/wp-content/uploads/schedule_uploads/759162/LAB-14-Guidance-on-the-calibration-of-weighing-machines.pdf",
      },
    ],
    conformanceNotes: [
      {
        ref: "cg-18 (erro de indicação)",
        note: "E = I − m_ref, onde I é a indicação do ENSAIO DE ERRO (leitura líquida carga−sem carga) e m_ref é a massa convencional dos padrões. O desvio-padrão de repetibilidade s vem de um ensaio SEPARADO com ≥5 carregamentos — mantidos distintos aqui.",
      },
      {
        ref: "cg-18 (incerteza da indicação)",
        note: "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc): arredondamento nas leituras de zero E de carga (cada uma retangular d/(2√3)), repetibilidade (Tipo A, s) e excentricidade.",
      },
      {
        ref: "cg-18 (incerteza da massa de referência)",
        note: "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)]: valor certificado U/k, empuxo do ar e deriva.",
      },
      {
        ref: "cg-18 (incerteza combinada)",
        note: "Combinação por soma quadrática (RSS), entradas não correlacionadas.",
      },
    ],
    verificarItems: [
      {
        item: "Empuxo u(δm_B) entra como incerteza-padrão (u_empuxo); calcule-o pelas equações de empuxo da cg-18, pela densidade do ar ou pelo emp da classe do peso. Para pesos E2/E1 o empuxo normalmente DOMINA o orçamento — não use 0. A deriva u(δm_D) (u_deriva: D = k_D·U, k_D∈[1,3], conforme a cg-18) é preenchida automaticamente a partir do padrão de referência selecionado quando o certificado declara deriva (editável); confira contra o certificado.",
        severity: "action",
        fieldKeys: ["u_empuxo", "u_deriva"],
      },
      {
        item: "Convecção é situacional — relevante para classe F1 ou melhor e dependente de aclimatização; some u(δm_conv)=Δm_conv/√3 quando se aplicar.",
        severity: "info",
      },
      {
        item: "O divisor de repetibilidade é s (indicação única do ensaio de erro); use s/√N só se a indicação reportada for a média de N leituras. Aqui indicacao é uma leitura única, então usa-se s.",
        severity: "info",
        fieldKeys: ["indicacao", "rep_1", "rep_2", "rep_3", "rep_4", "rep_5"],
      },
      {
        item: "A massa convencional m_ref, a incerteza expandida U e o fator k do peso-padrão são preenchidos automaticamente a partir do padrão de referência selecionado (editável); confira-os contra o certificado do padrão antes de emitir (cg-18: u(δm_c) = U/k; na maioria dos certificados k=2). Para uma carga de vários pesos, some os δm_c por peso ARITMETICAMENTE (correlacionados), não em quadratura (cg-18; UKAS LAB 14) — a soma aritmética ≥ soma quadrática, logo é o tratamento CONSERVADOR.",
        severity: "action",
        fieldKeys: ["incerteza_padrao", "k_referencia", "m_ref"],
      },
      {
        item: "CONFIRMADO (auditoria contra cg-18 Apêndice B3 + EA-4/02 Tabela E.1): o fator de abrangência k é CALCULADO (ν_eff por Welch–Satterthwaite + t-Student bicaudal a 95,45%) e reproduz a tabela H1 do guia (ν_eff≈15538, k=2,00 no ponto 100 g). As fórmulas de cobertura foram mantidas inalteradas. ν_rep = n−1 = 4 vale para exatamente 5 leituras de repetibilidade; termos Tipo B com ν=∞.",
        severity: "info",
        fieldKeys: ["rep_1", "rep_2", "rep_3", "rep_4", "rep_5"],
      },
    ],
    omittedComponents: [
      {
        ref: "cg-18 (convecção)",
        component: "Convecção u(δm_conv) = Δm_conv/√3",
        appliesWhen: "classe F1 ou melhor; dependente de aclimatização",
      },
      {
        ref: "cg-18 (intervalo de escala)",
        component:
          "Intervalo de escala único: o template usa um só d (coluna resolucao) tanto no zero (d₀) quanto na carga (d_L), ou seja, presume d₀ = d_L. Para instrumento multi-intervalo o d_I varia com a carga (nota da cg-18 sobre instrumentos multi-intervalo) — informe o d do intervalo de cada ponto.",
        appliesWhen:
          "instrumento multi-intervalo / multi-faixa (d varia com a carga)",
      },
    ],
    workedExample: {
      scenarioKey: "ponto_100g_h1",
      provenance: "cited_guide_table",
      source:
        "EURAMET cg-18 v4.0, Apêndice H1/A, opção 1, carga de 99,9999 g; os dígitos que o guia imprime (erro, contribuições, u(E), ν(eff), k e U(E)) e os demais números declarados são conferidos com a referência independente packages/method-templates/reference/independent-reference.py",
      expected: {
        erro: "0.0007",
        u_expandida: "0.001800415952878239",
      },
    },
    reviewStatus: "draft_pending_revalidation",
  },
  buildDraft,
  productDefinition: weighingProductDefinition,
  previewScenarios,
};
