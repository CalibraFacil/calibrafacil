import type { MethodPreviewScenario } from "@calibra-facil/method-definition";

import { defineTemplate } from "../define-template";
import { weighingInstrumentTranslations } from "../translations/weighing-instrument";
import type { MetrologyGovernance } from "../types";

const METHOD_NAME =
  "Calibração de Instrumento de Pesagem Não-Automático (NAWI) por Erro de Indicação";
const BALANCE_ASSET_TYPE_SLUG = "balanca-digital";
const methodDescription =
  "Calibração de instrumentos de pesagem não-automáticos (balanças eletrônicas) por erro de indicação E = indicação − m_ref (massa convencional dos padrões), conforme EURAMET cg-18. Incerteza combinando repetibilidade (Tipo A), arredondamento no zero e na carga, excentricidade, incerteza dos padrões, empuxo do ar e deriva, por soma quadrática; fator de abrangência k por Welch–Satterthwaite + t-Student a 95,45% (Apêndice B3). Convecção adiada ({{verify}}). Rascunho pendente de revisão metrológica.";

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
        drift: "deriva",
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
    key: "u_empuxo",
    label: "Incerteza de empuxo do ar (u(δm_B))",
    type: "number",
    unit: "g",
    quantityKind: "uncertainty",
  },
  {
    key: "deriva",
    label: "Limite de deriva dos padrões (D)",
    type: "number",
    unit: "g",
    quantityKind: "uncertainty",
  },
];

const repeatabilityReading = (index: number) => ({
  key: `leitura_${index}`,
  role: "reading",
  label: `Leitura ${index}`,
  type: "number",
  unit: "g",
  quantityKind: "indication",
});

const dataFields = [
  {
    key: "pontos_pesagem",
    tableRole: "calibration_points",
    pointColumn: "carga_nominal",
    label: "Pontos de calibração de pesagem",
    type: "table",
    required: true,
    columns: weighingColumns,
  },
  {
    key: "repetibilidade",
    tableRole: "repeatability",
    label: "Ensaio de repetibilidade",
    type: "table",
    required: true,
    columns: [
      {
        key: "carga",
        role: "condition",
        label: "Carga de ensaio",
        type: "text",
      },
      ...[1, 2, 3, 4, 5].map(repeatabilityReading),
    ],
  },
  {
    key: "excentricidade",
    tableRole: "eccentricity",
    label: "Ensaio de excentricidade",
    type: "table",
    required: true,
    columns: [
      {
        key: "posicao",
        role: "position",
        label: "Posição da carga",
        type: "text",
      },
      {
        key: "indicacao",
        role: "reading",
        label: "Indicação na posição (I_Li)",
        type: "number",
        unit: "g",
        quantityKind: "indication",
      },
    ],
  },
  {
    key: "indicacao_centro",
    label: "Indicação com a carga no centro (I_L1)",
    type: "number",
    unit: "g",
    required: true,
  },
  {
    key: "carga_excentricidade",
    label: "Carga do ensaio de excentricidade (L_ecc)",
    type: "number",
    unit: "g",
    required: true,
  },
];

const REPEATABILITY_SCOPE = {
  kind: "table_row",
  tableKey: "repetibilidade",
} as const;
const ECCENTRICITY_SCOPE = {
  kind: "table_row",
  tableKey: "excentricidade",
} as const;

const formulas = [
  {
    outputKey: "media_repetibilidade",
    label: "Média do ensaio de repetibilidade",
    expression:
      "(leitura_1 + leitura_2 + leitura_3 + leitura_4 + leitura_5) / 5",
    scope: REPEATABILITY_SCOPE,
    unit: "g",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "variancia",
    label: "Variância de uma indicação (s²)",
    expression:
      "((leitura_1 - media_repetibilidade) ^ 2 + (leitura_2 - media_repetibilidade) ^ 2 + (leitura_3 - media_repetibilidade) ^ 2 + (leitura_4 - media_repetibilidade) ^ 2 + (leitura_5 - media_repetibilidade) ^ 2) / 4",
    scope: REPEATABILITY_SCOPE,
    unit: "g²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "desvio_padrao",
    label: "Desvio-padrão de uma indicação (s)",
    expression: "sqrt(variancia)",
    scope: REPEATABILITY_SCOPE,
    unit: "g",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "maior_variancia",
    label: "Maior variância do ensaio de repetibilidade (s²)",
    expression: "max(variancia)",
    unit: "g²",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "diferenca_excentricidade",
    label: "Diferença à indicação no centro (ΔI_ecc)",
    expression: "indicacao - indicacao_centro",
    scope: ECCENTRICITY_SCOPE,
    unit: "g",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  },
  {
    outputKey: "diferenca_excentricidade_abs",
    label: "Diferença absoluta à indicação no centro",
    expression: "abs(diferenca_excentricidade)",
    scope: ECCENTRICITY_SCOPE,
    unit: "g",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "maior_diferenca_excentricidade",
    label: "Maior diferença de excentricidade (|ΔI_ecc|max)",
    expression: "max(diferenca_excentricidade_abs)",
    unit: "g",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
];

const TABLE = "pontos_pesagem";

const fromColumn = (columnKey: string) => ({
  kind: "table_column",
  tableKey: TABLE,
  columnKey,
});

const atZero = () => ({ kind: "constant", value: 0 });

const measurementModels = [
  {
    key: "erro_indicacao",
    label: "Erro de indicação (E)",
    scope: ROW_SCOPE,
    measurand: "E",
    expression: "I - m_ref + dI_dig0 + dI_digL + dI_rep + dI_ecc + dm_B + dm_D",
    outputUnit: "g",
    coverageProbability: "0.9545",
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    reporting: { includeInCertificate: true, role: "primary_result" },
    quantities: [
      {
        symbol: "I",
        label: "Indicação no ensaio de erro",
        unit: "g",
        source: fromColumn("indicacao"),
        uncertainty: { kind: "standard", standardUncertainty: 0 },
      },
      {
        symbol: "m_ref",
        label: "Massa convencional dos padrões",
        unit: "g",
        source: fromColumn("m_ref"),
        uncertainty: {
          kind: "normal",
          expandedUncertainty: "incerteza_padrao",
          coverageFactor: "k_referencia",
        },
      },
      {
        symbol: "dI_dig0",
        label: "Arredondamento no zero",
        unit: "g",
        source: atZero(),
        uncertainty: { kind: "rectangular", halfWidth: "resolucao / 2" },
      },
      {
        symbol: "dI_digL",
        label: "Arredondamento na carga",
        unit: "g",
        source: atZero(),
        uncertainty: {
          kind: "rectangular",
          halfWidth: "if_zero(m_ref, 0, resolucao / 2)",
        },
      },
      {
        symbol: "dI_rep",
        label: "Repetibilidade de uma indicação",
        unit: "g",
        source: atZero(),
        uncertainty: {
          kind: "typeA",
          variance: "maior_variancia",
          averagedReadings: 1,
        },
        degreesOfFreedom: 4,
      },
      {
        symbol: "dI_ecc",
        label: "Excentricidade",
        unit: "g",
        source: atZero(),
        uncertainty: {
          kind: "rectangular",
          halfWidth:
            "indicacao * maior_diferenca_excentricidade / (2 * carga_excentricidade)",
        },
      },
      {
        symbol: "dm_B",
        label: "Empuxo do ar",
        unit: "g",
        source: atZero(),
        uncertainty: { kind: "standard", standardUncertainty: "u_empuxo" },
      },
      {
        symbol: "dm_D",
        label: "Deriva dos padrões",
        unit: "g",
        source: atZero(),
        uncertainty: { kind: "rectangular", halfWidth: "deriva" },
      },
    ],
  },
];

const curveFits = [
  {
    key: "aproximacao_erro",
    label: "Erro de indicação aproximado por uma reta pela origem (E_appr)",
    tableKey: TABLE,
    x: { kind: "column", columnKey: "indicacao" },
    y: { kind: "model", key: "erro_indicacao" },
    uncertainty: "stated",
    degree: 1,
    intercept: false,
    coverageProbability: "0.9545",
    degreesOfFreedomRule: "truncated",
    sharedQuantities: ["m_ref", "dm_B", "dm_D"],
    xUnit: "g",
    outputUnit: "g",
    reporting: { includeInCertificate: true },
  },
];

const certificateContent = {
  procedureCode: "{{verify}}",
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
        "A incerteza expandida é U = k·u_c, com o fator de abrangência k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t-Student para uma probabilidade de abrangência de aproximadamente 95,45% (cg-18 Apêndice B3). k tende a 2 quando as contribuições Tipo B predominam e aumenta (p.ex. ~2,87 em carga nula) quando a repetibilidade predomina. Quando uma contribuição retangular domina (as demais somam no máximo 0,3 dela), k é o fator da distribuição retangular, 1,65 para 95 % (EA-4/02 §S9.14). O 1,65 é o fator dessa distribuição sozinha: o método toma o que ela tem em conjunto com as demais contribuições, que cobre a probabilidade declarada (para uma retangular a 95,45 %, de 1,65 sem nenhuma outra a 1,75 com as demais em 0,3 dela); uma contribuição de poucos graus de liberdade entra ampliada pelo próprio fator de Student.",
        "{{verify}} A contribuição de convecção (§7.1.2.4) não está incluída (relevante para classe F1 ou superior).",
        "O desvio-padrão de repetibilidade declarado refere-se a uma única indicação, e o maior deles entra na incerteza de cada ponto (EURAMET cg-18 §7.1.1.3, §8.3). A excentricidade é declarada pela diferença ΔI_ecc da indicação em cada posição à indicação com a carga no centro e pela maior delas, que entra na incerteza proporcionalmente à carga (cg-18 §6.3, §7.1.1.4; DOQ-CGCRE-097 10.4.1).",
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

const H1_POINTS = [
  [50, 50.0, 50.0004, 0.00003, 0.000103, 0.0000375],
  [100, 99.9999, 100.0006, 0.00005, 0.000201, 0.0000625],
  [150, 149.9999, 150.0009, 0.00008, 0.000304, 0.0001],
  [220, 220.0001, 220.0014, 0.000124, 0.000446, 0.000155],
] as const;

const h1Approximation: MethodPreviewScenario = {
  key: "aproximacao_h1",
  label:
    "Quatro cargas e a aproximação do erro por uma reta pela origem (cg-18 Apêndice H1, empuxo pela variação de temperatura, H1.4/A)",
  inputs: {
    pontos_pesagem: H1_POINTS.map(
      ([carga, mRef, indicacao, incerteza, empuxo, deriva]) => ({
        carga_nominal: carga,
        m_ref: mRef,
        indicacao,
        incerteza_padrao: incerteza,
        k_referencia: 2,
        resolucao: 0.0001,
        u_empuxo: empuxo,
        deriva,
      }),
    ),
    repetibilidade: [
      {
        carga: "100 g",
        leitura_1: 100.0006,
        leitura_2: 100.0003,
        leitura_3: 100.0005,
        leitura_4: 100.0004,
        leitura_5: 100.0005,
      },
    ],
    excentricidade: [
      { posicao: "2", indicacao: 100.0004 },
      { posicao: "3", indicacao: 100.0005 },
      { posicao: "4", indicacao: 100.0007 },
      { posicao: "5", indicacao: 100.0005 },
    ],
    indicacao_centro: 100.0006,
    carga_excentricidade: 100,
  },
};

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
          u_empuxo: 0.000889,
          deriva: 0.0000625,
        },
      ],
      repetibilidade: [
        {
          carga: "100 g",
          leitura_1: 100.0006,
          leitura_2: 100.0003,
          leitura_3: 100.0005,
          leitura_4: 100.0004,
          leitura_5: 100.0005,
        },
      ],
      excentricidade: [
        { posicao: "2", indicacao: 100.0004 },
        { posicao: "3", indicacao: 100.0005 },
        { posicao: "4", indicacao: 100.0007 },
        { posicao: "5", indicacao: 100.0005 },
      ],
      indicacao_centro: 100.0006,
      carga_excentricidade: 100,
    },
    expected: {
      measurementModels: {
        erro_indicacao: {
          estimate: [0.0007],
          standardUncertainty: ["0.0009001378357415343"],
          effectiveDegreesOfFreedom: [15538.50938142918],
          coverageFactor: ["2.000163352964666"],
          expandedUncertainty: ["0.001800422711667145"],
        },
      },
    },
  },
  h1Approximation,
];

const governance: MetrologyGovernance = {
  summary:
    "Template de massa genérico, fundamentado em guia (EURAMET cg-18): calibração de balança/NAWI por erro de indicação, com o orçamento de incerteza validado contra o exemplo H1 do guia. Rascunho pendente de revisão metrológica.",
  measurand: "E = indicação − m_ref (cg-18)",
  model: "gum_measurement_model",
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
      note: "u²(I) = d₀²/12 + d_L²/12 + u²(δI_rep) + u²(δI_ecc): arredondamento nas leituras de zero E de carga (cada uma retangular d/(2√3)), repetibilidade (Tipo A, s) e excentricidade. Num ponto sem peso (massa de referência nula) a indicação é o próprio zero: só o arredondamento no zero e a repetibilidade contribuem, como no exemplo do guia, e o arredondamento na carga não entra.",
    },
    {
      ref: "cg-18 (incerteza da massa de referência)",
      note: "u²(m_ref) = u²(δm_c) + u²(δm_B) + u²(δm_D) [+ u²(δm_conv)]: valor certificado U/k, empuxo do ar e deriva.",
    },
    {
      ref: "cg-18 (incerteza combinada)",
      note: "Combinação por soma quadrática (RSS), entradas não correlacionadas.",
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
      item: "Empuxo u(δm_B) entra como incerteza-padrão (u_empuxo); calcule-o pelas equações de empuxo da cg-18, pela densidade do ar ou pelo emp da classe do peso. Para pesos E2/E1 o empuxo normalmente DOMINA o orçamento — não use 0. O limite de deriva D dos pesos (deriva: D = k_D·U, com k_D entre 1 e 3, ou o erro máximo admissível da classe sem histórico, conforme a cg-18) entra como retangular, u(δm_D) = D/√3; é preenchido automaticamente a partir do padrão de referência selecionado quando o padrão declara um limite de deriva (editável); confira contra o certificado. Este template toma o empuxo como incerteza-padrão de distribuição normal; o método de balança por equilíbrio de massa o toma como retangular de semiamplitude dada. Com o empuxo dominante, aqui k segue Student (cerca de 2,00), e lá pode ser o fator retangular 1,65, o que dá um U cerca de 17 % menor para o mesmo orçamento (no exemplo de 150 g do guia: 0,00221 g contra 0,00267 g).",
      severity: "action",
      fieldKeys: ["u_empuxo", "deriva"],
    },
    {
      item: "Convecção é situacional — relevante para classe F1 ou melhor e dependente de aclimatização; some u(δm_conv)=Δm_conv/√3 quando se aplicar.",
      severity: "info",
    },
    {
      item: "O divisor de repetibilidade é s (indicação única do ensaio de erro); use s/√N só se a indicação reportada for a média de N leituras. Aqui indicacao é uma leitura única, então usa-se s.",
      severity: "info",
      fieldKeys: ["indicacao", "repetibilidade"],
    },
    {
      item: "A massa convencional m_ref, a incerteza expandida U e o fator k do peso-padrão são preenchidos automaticamente a partir do padrão de referência selecionado (editável); confira-os contra o certificado do padrão antes de emitir (cg-18: u(δm_c) = U/k; na maioria dos certificados k=2). Para uma carga de vários pesos, some os δm_c por peso ARITMETICAMENTE (correlacionados), não em quadratura (cg-18; UKAS LAB 14) — a soma aritmética ≥ soma quadrática, logo é o tratamento CONSERVADOR.",
      severity: "action",
      fieldKeys: ["incerteza_padrao", "k_referencia", "m_ref"],
    },
    {
      item: "CONFIRMADO (auditoria contra cg-18 Apêndice B3 + EA-4/02 Tabela E.1): o fator de abrangência k é CALCULADO (ν_eff por Welch–Satterthwaite + t-Student bicaudal a 95,45%) e reproduz a tabela H1 do guia (ν_eff≈15538, k=2,00 no ponto 100 g). As fórmulas de cobertura foram mantidas inalteradas. ν_rep = n−1 = 4 vale para exatamente 5 leituras de repetibilidade; termos Tipo B com ν=∞.",
      severity: "info",
      fieldKeys: ["repetibilidade"],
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
    {
      ref: "cg-18 (incerteza em uso)",
      component:
        'Incerteza de um resultado de pesagem em uso: não é resultado da calibração. A cg-18 a admite como informação anexada ao certificado "sem se tornar parte dele", e ela depende das condições de uso que a calibração não mede (variação de temperatura no local, empuxo dos objetos pesados, intervalo entre ajustes, modo de operação).',
      appliesWhen:
        "quando o cliente pede a incerteza de uso; calcule-a com as condições de uso que ele declarar",
    },
  ],
  workedExample: {
    scenarioKey: "ponto_100g_h1",
    provenance: "cited_guide_table",
    source:
      "EURAMET cg-18 v4.0, Apêndice H1/A, opção 1, carga de 99,9999 g; os dígitos que o guia imprime (erro, contribuições, u(E), ν(eff), k e U(E)) e os demais números declarados são conferidos com a referência independente packages/method-templates/reference/independent-reference.py",
    expected: {
      "erro_indicacao.estimate": "0.0007",
      "erro_indicacao.expandedUncertainty": "0.001800422711667145",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const weighingInstrumentTemplate = defineTemplate({
  key: "weighing-instrument",
  templateVersion: 14,
  discipline: "mass",
  citations: ["EURAMET cg-18 v4.0", "EA-4/02 M:2022", "UKAS LAB 14 ed.8"],
  assetTypeSlug: BALANCE_ASSET_TYPE_SLUG,
  source: {
    name: METHOD_NAME,
    description: methodDescription,
    dataFields,
    formulas,
    measurementModels,
    curveFits,
    certificateContent,
    previewScenarios,
    governance,
  },
  translations: weighingInstrumentTranslations,
});
