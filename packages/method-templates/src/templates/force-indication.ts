import type { MethodPreviewScenario } from "@calibra-facil/method-definition";

import { defineTemplate } from "../define-template";
import { forceIndicationTranslations } from "../translations/force-indication";
import type { MetrologyGovernance } from "../types";

const METHOD_NAME =
  "Calibração de Instrumento de Medição de Força em Uso Industrial por Comparação Direta";
const FORCE_ASSET_TYPE_SLUG = "dinamometro";
const methodDescription =
  "Calibração de um instrumento de medição de força em uso industrial (dinamômetro, célula de carga com indicador, indicador de força de uma máquina de ensaio) por comparação direta com forças crescentes contra uma força de referência (máquina de força ou instrumento de transferência calibrado), em três séries, como a EURAMET cg-4 v3.0 trata a calibração de máquinas de ensaio pela ISO 7500-1 (Anexo B). Erro de indicação E = média das três séries − força de referência. Incerteza pela equação (30) da cg-4: repetibilidade (desvio-padrão da média das séries), resolução no zero e na força aplicada, e as contribuições do padrão (calibração, temperatura, deriva e aproximação à equação de interpolação, equação (32)). Não é a classificação de um instrumento de transferência pela ISO 376, que este método não faz. Fator de abrangência k por Welch–Satterthwaite e t-Student a 95,45 %. Rascunho pendente de revisão metrológica.";

const ROW_SCOPE = { kind: "table_row", tableKey: "pontos_forca" } as const;

const reading = (index: number) => ({
  key: `leitura_${index}`,
  role: "reading",
  label: `Indicação na série ${index}`,
  type: "number",
  unit: "N",
  quantityKind: "indication",
});

const forceColumns = [
  {
    key: "valor_referencia",
    label: "Força de referência",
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
    label: "Incerteza expandida da força de referência (U)",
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
    key: "resolucao_zero",
    label: "Resolução do indicador no zero",
    type: "number",
    unit: "N",
    quantityKind: "resolution",
  },
  {
    key: "resolucao",
    label: "Resolução do indicador na força aplicada",
    type: "number",
    unit: "N",
    quantityKind: "resolution",
  },
  {
    key: "u_aproximacao",
    label:
      "Incerteza-padrão da aproximação à equação de interpolação do padrão",
    type: "number",
    unit: "N",
    quantityKind: "uncertainty",
  },
  ...[1, 2, 3].map(reading),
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
  {
    key: "deriva_padrao",
    label:
      "Maior variação relativa da sensibilidade do padrão entre duas calibrações consecutivas",
    type: "number",
    unit: "%",
    required: true,
  },
  {
    key: "coef_temperatura_padrao",
    label: "Coeficiente de temperatura da sensibilidade do padrão",
    type: "number",
    unit: "%/K",
    required: true,
  },
  {
    key: "diferenca_temperatura",
    label:
      "Diferença entre a temperatura desta calibração e a da calibração do padrão",
    type: "number",
    unit: "K",
    required: true,
  },
];

const TABLE = "pontos_forca";

const fromColumn = (columnKey: string) => ({
  kind: "table_column",
  tableKey: TABLE,
  columnKey,
});

const atZero = () => ({ kind: "constant", value: 0 });

const measurementModels = [
  {
    key: "erro_forca",
    label: "Erro de indicação (E)",
    scope: ROW_SCOPE,
    measurand: "E",
    expression:
      "F_i - F_ref + dF_res_zero + dF_res_carga + dF_temperatura + dF_deriva + dF_aproximacao",
    outputUnit: "N",
    coverageProbability: "0.9545",
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    reporting: { includeInCertificate: true, role: "primary_result" },
    quantities: [
      {
        symbol: "F_i",
        label: "Média das indicações nas três séries",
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
        label: "Resolução do indicador no zero",
        unit: "N",
        source: atZero(),
        uncertainty: { kind: "rectangular", halfWidth: "resolucao_zero / 2" },
      },
      {
        symbol: "dF_res_carga",
        label: "Resolução do indicador na força aplicada",
        unit: "N",
        source: atZero(),
        uncertainty: { kind: "rectangular", halfWidth: "resolucao / 2" },
      },
      {
        symbol: "dF_temperatura",
        label: "Temperatura do padrão",
        unit: "N",
        source: atZero(),
        uncertainty: {
          kind: "rectangular",
          halfWidth:
            "valor_referencia * coef_temperatura_padrao * abs(diferenca_temperatura) / 100",
        },
      },
      {
        symbol: "dF_deriva",
        label: "Deriva da sensibilidade do padrão",
        unit: "N",
        source: atZero(),
        uncertainty: {
          kind: "rectangular",
          halfWidth: "valor_referencia * deriva_padrao / 100",
        },
      },
      {
        symbol: "dF_aproximacao",
        label: "Aproximação à equação de interpolação do padrão",
        unit: "N",
        source: atZero(),
        uncertainty: { kind: "standard", standardUncertainty: "u_aproximacao" },
      },
    ],
  },
];

const certificateContent = {
  procedureCode: "—",
  referenceStandards: ["EURAMET cg-4 v3.0", "EA-4/02 M:2022"],
  certifiedValuesDisplay: "hidden",
  uncertaintyBudgetDisplay: "full",
  sections: [
    {
      kind: "paragraphs",
      title: "MÉTODO",
      paragraphs: [
        "A calibração é realizada por comparação direta entre a força de referência e a indicação do instrumento, com forças crescentes, em três séries. O erro de indicação é E = média das indicações nas três séries − força de referência, como a EURAMET cg-4 v3.0 trata a calibração de instrumentos de força em uso industrial (seção 7.2 e Anexo B). Esta calibração não classifica o instrumento segundo a ISO 376.",
      ],
    },
    {
      kind: "definition_list",
      title: "CONVENÇÕES",
      items: [
        { term: "F_ref", definition: "Força de referência." },
        {
          term: "E",
          definition: "Erro de indicação (média das indicações − F_ref).",
        },
        {
          term: "U",
          definition:
            "Incerteza expandida (U = k·u_c), com k informado junto ao resultado.",
        },
        {
          term: "k",
          definition:
            "Fator de abrangência por t-Student a ≈95,45 % (Welch–Satterthwaite); varia com os graus de liberdade efetivos.",
        },
      ],
    },
    {
      kind: "paragraphs",
      title: "INCERTEZA DE MEDIÇÃO",
      paragraphs: [
        "A incerteza-padrão combinada foi determinada conforme a EURAMET cg-4 v3.0, equações (30) a (32), e a EA-4/02, combinando por soma quadrática a repetibilidade (desvio-padrão da média das três séries), a resolução do indicador no zero e na força aplicada, a incerteza da força de referência (U/k do certificado do padrão), o efeito da temperatura e a deriva da sensibilidade do padrão e a aproximação à sua equação de interpolação.",
        "A incerteza expandida é U = k·u_c, com o fator de abrangência k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t-Student para uma probabilidade de abrangência de aproximadamente 95,45 % (EA-4/02 Apêndice E). Como a repetibilidade vem de três séries (menos de dez observações), um k = 2 fixo não se aplica (EA-4/02 §5.3): k tende a 2 quando os termos Tipo B predominam e aumenta quando a repetibilidade predomina. Quando uma contribuição retangular domina (as demais somam no máximo 0,3 dela), k é o fator da distribuição retangular, 1,65 para 95 % (EA-4/02 §S9.14). O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as demais contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as demais em 0,3 dela); uma contribuição de poucos graus de liberdade entra ampliada pelo próprio fator de Student.",
        "Os resultados valem para forças crescentes e para o modo de carregamento (tração ou compressão) da calibração. As contribuições do uso posterior do instrumento (reversibilidade em forças decrescentes, condições de introdução da força, componentes parasitas, perfil tempo-carga, indicador substituto, força dinâmica, efeitos eletromagnéticos; EURAMET cg-4 seção 7.1) não fazem parte desta incerteza de calibração.",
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
    key: "ponto_2kN_cg4_anexo_b",
    label:
      "Ponto de 2 kN da EURAMET cg-4 Anexo B: os erros das três séries do guia (0,43 %, 0,41 % e 0,49 %), erro médio 0,443 % (o guia imprime 0,44 %) e repetibilidade 0,024 %",
    inputs: {
      pontos_forca: [
        {
          valor_referencia: 2000,
          incerteza_referencia: 6.4,
          k_referencia: 2,
          resolucao_zero: 10,
          resolucao: 10,
          u_aproximacao: 0,
          leitura_1: 2008.6,
          leitura_2: 2008.2,
          leitura_3: 2009.8,
        },
      ],
      deriva_padrao: 0.1,
      coef_temperatura_padrao: 0.01,
      diferenca_temperatura: 0.5,
    },
    expected: {
      measurementModels: {
        erro_forca: {
          estimate: ["8.866666666666667"],
          standardUncertainty: ["5.336145092146993"],
          effectiveDegreesOfFreedom: ["30359.79701368343"],
          coverageFactor: ["2.000084795387547"],
          expandedUncertainty: ["10.67274266478508"],
        },
      },
    },
  },
  {
    key: "ponto_1kN_repeti_domina",
    label:
      "Ponto de 1 kN com U do padrão de 0,01 N e padrão sem deriva nem efeito de temperatura: a repetibilidade domina",
    inputs: {
      pontos_forca: [
        {
          valor_referencia: 1000,
          incerteza_referencia: 0.01,
          k_referencia: 2,
          resolucao_zero: 0.001,
          resolucao: 0.001,
          u_aproximacao: 0,
          leitura_1: 1000.2,
          leitura_2: 1000.1,
          leitura_3: 1000.3,
        },
      ],
      deriva_padrao: 0,
      coef_temperatura_padrao: 0,
      diferenca_temperatura: 0,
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
    "Calibração de instrumento de medição de força em uso industrial por comparação direta, com forças crescentes e três séries, como a EURAMET cg-4 v3.0 trata a calibração pela ISO 7500-1 (equações 30 a 32, Anexo B). O orçamento reproduz o do Anexo B do guia. Não cobre a classificação de instrumentos de transferência pela ISO 376. RASCUNHO pendente de revisão metrológica.",
  measurand:
    "E = média das indicações nas três séries − força de referência (EURAMET cg-4 v3.0)",
  model: "gum_measurement_model",
  sources: [
    {
      title: "EURAMET cg-4",
      edition: "v3.0 (02/2022)",
      section: "equações (30) a (32); Anexo B",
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
      ref: "cg-4 v3.0, seções 6 e 7 (qual calibração)",
      note: "A cg-4 trata dois casos de calibração de instrumentos. A calibração de um instrumento de transferência pela ISO 376 tem seis séries com rotações de 120°, séries decrescentes, ensaio de fluência, erro de zero e a equação de interpolação ajustada, e sua incerteza soma oito componentes (equação 15), com k = 2 apoiado em pelo menos 32 deflexões. A calibração de um instrumento em uso industrial contra uma força de referência (ISO 7500-1, Anexo B) tem três séries crescentes e a incerteza da equação (30). Este método é o segundo caso.",
    },
    {
      ref: "cg-4 v3.0 eq. (30) e (31)",
      note: "W = k·√(w_rep² + w_res² + w_std²). w_rep é o desvio-padrão da média do erro nas três séries (Tipo A, ν = 2). w_res soma a resolução no zero e na força aplicada, cada uma dividida por √12 (retangular de meia-largura r/2).",
    },
    {
      ref: "cg-4 v3.0 eq. (32)",
      note: "w_std = √(w_cal² + w_temp² + w_drift² + w_approx²): a incerteza da força de referência (U/k do certificado do padrão), o efeito da temperatura (coeficiente de temperatura do padrão vezes a diferença à temperatura de sua calibração, retangular), a deriva (a maior variação da sensibilidade do padrão entre duas calibrações consecutivas, retangular) e a aproximação à equação de interpolação do padrão (zero quando o indicador usa a equação de calibração do certificado).",
    },
    {
      ref: "cg-4 v3.0, Anexo B",
      note: "O exemplo do método é o ponto de 2 kN do Anexo B do guia, com as indicações que dão os erros das três séries que o guia imprime (0,43 %, 0,41 % e 0,49 % de 2000 N: 2008,6 N, 2008,2 N e 2009,8 N): o erro médio é 0,443 % (o guia imprime 0,44 %) e a repetibilidade 0,024 %, e o orçamento reproduz w_res 0,204 %, w_cal 0,160 %, w_temp 0,003 %, w_drift 0,058 %, w_c 0,267 %, e W 0,534 % (11 N) com k = 2. As forças de referência de cada série do Anexo B vêm dos coeficientes de calibração do instrumento de transferência, que o guia não imprime; por isso cada série toma a força nominal como referência. Os nove pontos do anexo são conferidos em teste.",
    },
    {
      ref: "cg-4 v3.0 eq. (30) e EA-4/02",
      note: "O Anexo B dobra w_c (k = 2). A equação (30) deixa k em aberto, e a EA-4/02 só admite k = 2 quando nenhum termo Tipo A vem de menos de dez observações; com três séries ν = 2, por isso este método toma k da distribuição t nos graus de liberdade efetivos (Welch–Satterthwaite). No exemplo do Anexo B a repetibilidade é pequena e k = 2,00; quando ela domina, k chega a 4,5.",
    },
    {
      ref: "cg-4 v3.0 (repetibilidade agrupada)",
      note: "A repetibilidade vem das três séries de cada ponto, como no Anexo B; o guia não a toma do histórico do instrumento, e o método não declara repetibilidade agrupada.",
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
      ref: "cg-4 v3.0 eq. (32) (w_cal)",
      item: "A força de referência, a incerteza expandida U e o fator k do padrão são preenchidos a partir do padrão selecionado (editável). Para um instrumento de transferência, U é a incerteza da força calculada pela sua equação de interpolação na força do ponto (a do seu certificado); confira-a contra o certificado antes de emitir.",
      severity: "action",
      fieldKeys: ["valor_referencia", "incerteza_referencia", "k_referencia"],
    },
    {
      ref: "cg-4 v3.0 (w_drift)",
      item: "VALOR a informar: a maior variação relativa da sensibilidade do padrão entre duas calibrações consecutivas, em %, tomada como meia-largura retangular. Sem histórico, a cg-4 sugere estimá-la pelo desempenho de padrões semelhantes; use 0 só para uma máquina de peso morto.",
      severity: "action",
      fieldKeys: ["deriva_padrao", "dF_deriva"],
    },
    {
      ref: "cg-4 v3.0 eq. (29) (w_temp)",
      item: "VALOR a informar: o coeficiente de temperatura da sensibilidade do padrão (%/K, da especificação do fabricante; a eq. 29 o dá por 10 K) e a diferença entre a temperatura desta calibração e a da calibração do padrão.",
      severity: "action",
      fieldKeys: [
        "coef_temperatura_padrao",
        "diferenca_temperatura",
        "dF_temperatura",
      ],
    },
    {
      ref: "cg-4 v3.0 (resolução)",
      item: "A resolução no zero e na força aplicada é a do indicador; se a leitura flutua mais que a resolução, use a metade da amplitude da flutuação.",
      severity: "info",
      fieldKeys: ["resolucao_zero", "resolucao"],
    },
    {
      ref: "cg-4 v3.0 (aproximação à equação)",
      item: "u_aproximacao é zero quando o indicador do padrão usa a equação de calibração do seu certificado; quando ele interpola linearmente entre pontos, informe a incerteza-padrão dessa aproximação.",
      severity: "action",
      fieldKeys: ["u_aproximacao", "dF_aproximacao"],
    },
  ],
  omittedComponents: [
    {
      ref: "cg-4 v3.0 (ISO 376)",
      component:
        "Classificação de instrumento de transferência pela ISO 376: reprodutibilidade em séries giradas de 120° (w₂), repetibilidade numa orientação (w₃), fluência (w₅), deriva de zero (w₆) e interpolação (w₈), com a equação de interpolação ajustada e a curva de w_c ajustada sobre a faixa. O método avalia cada ponto por si e não ajusta uma equação de interpolação nem uma curva de incerteza: o motor dá um resultado escalar por ponto.",
      appliesWhen:
        "calibração de instrumento de transferência para classificação pela ISO 376",
    },
    {
      ref: "cg-4 v3.0 eq. (27)",
      component:
        "Reversibilidade — w_rev = v/(100 %·√3), de uma série decrescente",
      appliesWhen:
        "quando o cliente pede forças decrescentes; o método calibra só forças crescentes",
    },
    {
      ref: "cg-4 v3.0 (resolução do padrão)",
      component:
        "Resolução do indicador do instrumento de transferência, que o Anexo B não conta (desprezível com leitura a 10⁻⁵ mV/V)",
      appliesWhen:
        "padrão lido com resolução não desprezível frente à sua incerteza; some-a em u_aproximacao ou na incerteza do padrão",
    },
    {
      ref: "cg-4 v3.0 (uso posterior)",
      component:
        "Condições de introdução da força, componentes parasitas, perfil tempo-carga, indicador substituto, força dinâmica e efeitos eletromagnéticos no uso posterior do instrumento",
      appliesWhen:
        "incerteza de uso, que o cliente calcula com as condições de uso; não é resultado desta calibração",
    },
  ],
  workedExample: {
    scenarioKey: "ponto_2kN_cg4_anexo_b",
    provenance: "cited_guide_table",
    source:
      "EURAMET cg-4 v3.0, Anexo B, força nominal de 2 kN, com os erros das três séries que o guia imprime; as contribuições, w_c e W impressos (com o fator 2 do guia) e os demais números declarados são conferidos com a referência independente packages/method-templates/reference/independent-reference.py",
    expected: {
      "erro_forca.estimate": "8.866666666666667",
      "erro_forca.standardUncertainty": "5.336145092146993",
      "erro_forca.expandedUncertainty": "10.67274266478508",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const forceIndicationTemplate = defineTemplate({
  key: "force-indication",
  templateVersion: 9,
  discipline: "force",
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
