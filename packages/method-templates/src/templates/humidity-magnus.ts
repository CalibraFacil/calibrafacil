import type { MethodPreviewScenario } from "@calibra-facil/method-definition";

import { defineTemplate } from "../define-template";
import { humidityMagnusTranslations } from "../translations/humidity-magnus";
import type { MetrologyGovernance } from "../types";

const METHOD_NAME =
  "Calibração de Higrômetro (UR) por Comparação em Câmara Climática";
const HYGROMETER_ASSET_TYPE_SLUG = "termohigrometro";
const methodDescription =
  "Calibração de higrômetros e termo-higrômetros em umidade relativa por comparação em câmara climática, contra um termômetro padrão e um higrômetro de ponto de orvalho padrão, como o guia DKD-R 5-8 (PTB/DKD, 2019) a descreve e calcula no exemplo de câmara climática do seu Apêndice A. Quatro modelos ligados: a temperatura do gás na câmara, o ponto de orvalho na câmara, a UR de referência calculada pela equação de pressão de vapor de saturação sobre água na escala ITS-90 (Hardy, 1998) e o erro de indicação E = UR indicada − UR de referência. Cada um conta o certificado, a resolução, a interpolação e a deriva do seu padrão, a homogeneidade e a estabilidade da câmara, e, no item, a resolução, a histerese, a dissipação de calor e o autoaquecimento. Fator de abrangência k por Welch–Satterthwaite e t-Student a 95,45 %. Rascunho pendente de revisão metrológica.";

const ROW_SCOPE = { kind: "table_row", tableKey: "pontos_umidade" } as const;

const kelvin = (celsius: string) => `(${celsius} + 273.15)`;

const hectokelvin = (celsius: string) => `(${kelvin(celsius)} / 100)`;

const vapourPressurePolynomial = (celsius: string) =>
  `(-0.28365744 / ${hectokelvin(celsius)} ^ 2 - 60.28076559 / ${hectokelvin(celsius)} + 19.54263612 - 2.737830188 * ${hectokelvin(celsius)} + 0.16261698 * ${hectokelvin(celsius)} ^ 2 + 0.00070229056 * ${hectokelvin(celsius)} ^ 3 - 0.000018680009 * ${hectokelvin(celsius)} ^ 4)`;

const waterLogarithmRatio = (dewPoint: string, gas: string) =>
  `(${vapourPressurePolynomial(dewPoint)} - ${vapourPressurePolynomial(gas)} + 2.7150305 * log(${kelvin(dewPoint)} / ${kelvin(gas)}))`;

const TRIPLE_POINT_KELVIN = "273.16";
const ICE_MINUS_WATER_LOG_TERMS_AT_TRIPLE_POINT =
  "-11.46917549077513794697391086090222";

const iceLogarithmRatio = (frostPoint: string, gas: string) =>
  `(-5866.6426 / ${kelvin(frostPoint)} + 22.32870244 + 0.0139387003 * ${kelvin(frostPoint)} - 0.000034262402 * ${kelvin(frostPoint)} ^ 2 + 0.000000027040955 * ${kelvin(frostPoint)} ^ 3 + 0.67063522 * log(${kelvin(frostPoint)} / ${TRIPLE_POINT_KELVIN}) - ${vapourPressurePolynomial(gas)} - 2.7150305 * log(${kelvin(gas)} / ${TRIPLE_POINT_KELVIN}) + ${ICE_MINUS_WATER_LOG_TERMS_AT_TRIPLE_POINT})`;

const relativeHumidity = (point: string, gas: string, frost: string) =>
  `100 * exp((1 - ${frost}) * ${waterLogarithmRatio(point, gas)} + ${frost} * ${iceLogarithmRatio(point, gas)})`;

const column = (
  key: string,
  label: string,
  unit: string,
  quantityKind: string,
  extra: Record<string, unknown> = {},
) => ({ key, label, type: "number", unit, quantityKind, ...extra });

const humidityColumns = [
  column("ur_nominal", "Ponto de umidade relativa", "%rh", "other"),
  column(
    "temperatura",
    "Temperatura média do termômetro padrão",
    "°C",
    "reference",
  ),
  column(
    "s_temperatura",
    "Desvio-padrão das leituras do termômetro padrão",
    "K",
    "uncertainty",
  ),
  column(
    "n_temperatura",
    "Número de leituras do termômetro padrão",
    "",
    "other",
  ),
  column(
    "correcao_termometro",
    "Correção do certificado do termômetro padrão",
    "K",
    "reference",
  ),
  column(
    "incerteza_termometro",
    "Incerteza expandida do certificado do termômetro padrão (U)",
    "K",
    "uncertainty",
  ),
  column(
    "k_termometro",
    "Fator k do certificado do termômetro padrão",
    "",
    "other",
  ),
  column(
    "ponto_orvalho",
    "Ponto de orvalho (ou de geada) médio do higrômetro de ponto de orvalho padrão",
    "°C",
    "reference",
  ),
  column(
    "s_orvalho",
    "Desvio-padrão das leituras do higrômetro de ponto de orvalho",
    "K",
    "uncertainty",
  ),
  column(
    "n_orvalho",
    "Número de leituras do higrômetro de ponto de orvalho",
    "",
    "other",
  ),
  column(
    "correcao_espelho",
    "Correção do certificado do higrômetro de ponto de orvalho",
    "K",
    "reference",
  ),
  column(
    "incerteza_espelho",
    "Incerteza expandida do certificado do higrômetro de ponto de orvalho (U)",
    "K",
    "uncertainty",
  ),
  column(
    "k_espelho",
    "Fator k do certificado do higrômetro de ponto de orvalho",
    "",
    "other",
  ),
  column(
    "inomogeneidade_t",
    "Inomogeneidade espacial da temperatura na câmara (meia-largura)",
    "K",
    "environment",
  ),
  column(
    "instabilidade_t",
    "Instabilidade temporal da temperatura na câmara (meia-largura)",
    "K",
    "environment",
  ),
  column(
    "radiacao",
    "Influência da radiação na temperatura (meia-largura)",
    "K",
    "environment",
  ),
  column(
    "inomogeneidade_td",
    "Inomogeneidade espacial do ponto de orvalho na câmara (meia-largura)",
    "K",
    "environment",
  ),
  column(
    "instabilidade_td",
    "Instabilidade temporal do ponto de orvalho na câmara (meia-largura)",
    "K",
    "environment",
  ),
  column("leitura_ur", "Umidade relativa média indicada", "%rh", "indication", {
    role: "reading",
  }),
  column(
    "s_ur",
    "Desvio-padrão das leituras do instrumento",
    "%rh",
    "uncertainty",
  ),
  column("n_ur", "Número de leituras do instrumento", "", "other"),
  column(
    "histerese_ur",
    "Diferença entre as indicações descendente e ascendente (0 sem sequência de histerese)",
    "%rh",
    "indication",
  ),
];

const scalar = (key: string, label: string, unit: string) => ({
  key,
  label,
  type: "number",
  unit,
  required: true,
});

const dataFields = [
  {
    key: "pontos_umidade",
    tableRole: "calibration_points",
    pointColumn: "ur_nominal",
    label: "Pontos de calibração de umidade",
    type: "table",
    required: true,
    columns: humidityColumns,
  },
  scalar("resolucao_termometro", "Resolução do termômetro padrão", "K"),
  scalar(
    "interpolacao_termometro",
    "Interpolação entre os pontos de calibração do termômetro padrão (meia-largura)",
    "K",
  ),
  scalar(
    "deriva_termometro",
    "Deriva do termômetro padrão desde a calibração (meia-largura)",
    "K",
  ),
  scalar(
    "conexao_termometro",
    "Técnica de conexão do termômetro padrão (meia-largura)",
    "K",
  ),
  scalar(
    "termoeletrica_termometro",
    "Tensões termoelétricas parasitas do termômetro padrão (meia-largura)",
    "K",
  ),
  scalar(
    "dissipacao_termometro",
    "Dissipação de calor do termômetro padrão (meia-largura)",
    "K",
  ),
  scalar(
    "autoaquecimento_termometro",
    "Autoaquecimento do termômetro padrão (meia-largura)",
    "K",
  ),
  scalar(
    "histerese_termometro",
    "Histerese do termômetro padrão (meia-largura)",
    "K",
  ),
  scalar(
    "resolucao_espelho",
    "Resolução do higrômetro de ponto de orvalho",
    "K",
  ),
  scalar(
    "interpolacao_espelho",
    "Interpolação entre os pontos de calibração do higrômetro de ponto de orvalho (meia-largura)",
    "K",
  ),
  scalar(
    "deriva_espelho",
    "Deriva do higrômetro de ponto de orvalho desde a calibração (meia-largura)",
    "K",
  ),
  scalar(
    "repetibilidade_espelho",
    "Repetibilidade do higrômetro de ponto de orvalho (meia-largura)",
    "K",
  ),
  scalar(
    "coef_ambiente_espelho",
    "Dependência do ponto de orvalho medido da temperatura ambiente do cabeçote",
    "K/K",
  ),
  scalar(
    "faixa_ambiente_espelho",
    "Faixa de temperatura ambiente coberta pela calibração do cabeçote (meia-largura)",
    "K",
  ),
  scalar(
    "perda_pressao",
    "Perda de pressão na linha de amostragem do higrômetro de ponto de orvalho",
    "mbar",
  ),
  scalar(
    "incerteza_perda_pressao",
    "Incerteza da perda de pressão (meia-largura)",
    "mbar",
  ),
  scalar(
    "sensibilidade_pressao",
    "Sensibilidade do ponto de orvalho à pressão no espelho",
    "K/mbar",
  ),
  scalar(
    "resolucao_ur",
    "Resolução da indicação de umidade do instrumento",
    "%rh",
  ),
  scalar(
    "dissipacao_item",
    "Dissipação de calor do sensor do instrumento (meia-largura)",
    "K",
  ),
  scalar(
    "autoaquecimento_item",
    "Autoaquecimento do sensor do instrumento (meia-largura)",
    "K",
  ),
  scalar(
    "aproximacao_formula",
    "Erro da equação de pressão de vapor e arredondamento da UR calculada (meia-largura)",
    "%rh",
  ),
  {
    key: "camada_espelho",
    label:
      "Camada no espelho nos pontos abaixo de 0 °C (0 = não informada; 1 = orvalho, água; 2 = geada, gelo)",
    type: "number",
    required: true,
    defaultValue: 0,
  },
];

const formulas = [
  {
    outputKey: "geada_ponto",
    label: "Geada no espelho neste ponto (1 = geada, 0 = orvalho)",
    expression: "if_zero(max(0, -ponto_orvalho), 0, camada_espelho - 1)",
    scope: ROW_SCOPE,
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "orvalho_corrigido",
    label: "Ponto de orvalho corrigido do espelho e da perda de pressão",
    expression:
      "ponto_orvalho + correcao_espelho + sensibilidade_pressao * perda_pressao",
    scope: ROW_SCOPE,
    unit: "°C",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "temperatura_corrigida",
    label: "Temperatura do gás corrigida do certificado",
    expression: "temperatura + correcao_termometro",
    scope: ROW_SCOPE,
    unit: "°C",
    reporting: { role: "auxiliary", group: "raw_calculation" },
  },
  {
    outputKey: "ur_referencia",
    label: "UR de referência",
    expression: relativeHumidity(
      "orvalho_corrigido",
      "temperatura_corrigida",
      "geada_ponto",
    ),
    scope: ROW_SCOPE,
    unit: "%rh",
    reporting: {
      includeInCertificate: true,
      role: "reference_value",
      group: "calibration_result",
    },
  },
];

const TABLE = "pontos_umidade";

const fromColumn = (columnKey: string) => ({
  kind: "table_column",
  tableKey: TABLE,
  columnKey,
});

const fromInput = (key: string) => ({ kind: "input", key });

const atZero = () => ({ kind: "constant", value: 0 });

const rectangular = (
  symbol: string,
  label: string,
  unit: string,
  halfWidth: string,
) => ({
  symbol,
  label,
  unit,
  source: atZero(),
  uncertainty: { kind: "rectangular", halfWidth },
});

const exactly = (symbol: string, label: string, unit: string, key: string) => ({
  symbol,
  label,
  unit,
  source: fromInput(key),
  uncertainty: { kind: "standard", standardUncertainty: 0 },
});

const meanOf = (
  symbol: string,
  label: string,
  unit: string,
  mean: string,
  deviation: string,
  count: string,
) => ({
  symbol,
  label,
  unit,
  source: fromColumn(mean),
  uncertainty: {
    kind: "typeA",
    variance: `${deviation} ^ 2`,
    averagedReadings: count,
  },
  degreesOfFreedom: `${count} - 1`,
});

const linked = (symbol: string, label: string, key: string) => ({
  symbol,
  label,
  uncertainty: { kind: "measurementModel", key },
});

const COVERAGE = {
  coverageProbability: "0.9545",
  degreesOfFreedomRule: "truncated",
  dominantContributionCoverage: "distribution_factor",
} as const;

const frostOnMirror = {
  symbol: "G",
  label: "Geada no espelho (1) ou orvalho (0)",
  source: { kind: "formula", key: "geada_ponto" },
  uncertainty: { kind: "standard", standardUncertainty: 0 },
  shared: true,
};

const formulaError = {
  ...rectangular(
    "dU_formula",
    "Equação de pressão de vapor e arredondamento",
    "%rh",
    "aproximacao_formula",
  ),
  shared: true,
};

const measurementModels = [
  {
    key: "temperatura_gas",
    label: "Temperatura do gás na câmara (T_S)",
    scope: ROW_SCOPE,
    measurand: "T_S",
    expression:
      "T_i + dT_cal + dT_res + dT_int + dT_dri + dT_con + dT_thv + dT_htd + dT_sht + dT_hys + dT_inho + dT_rad + dT_insta",
    outputUnit: "°C",
    ...COVERAGE,
    reporting: { includeInCertificate: false, role: "auxiliary" },
    quantities: [
      meanOf(
        "T_i",
        "Média das leituras do termômetro padrão",
        "°C",
        "temperatura",
        "s_temperatura",
        "n_temperatura",
      ),
      {
        symbol: "dT_cal",
        label: "Calibração do termômetro padrão",
        unit: "K",
        source: fromColumn("correcao_termometro"),
        uncertainty: {
          kind: "normal",
          expandedUncertainty: "incerteza_termometro",
          coverageFactor: "k_termometro",
        },
      },
      rectangular(
        "dT_res",
        "Resolução do termômetro padrão",
        "K",
        "resolucao_termometro / 2",
      ),
      rectangular(
        "dT_int",
        "Interpolação entre os pontos de calibração",
        "K",
        "interpolacao_termometro",
      ),
      rectangular(
        "dT_dri",
        "Deriva do termômetro padrão",
        "K",
        "deriva_termometro",
      ),
      rectangular("dT_con", "Técnica de conexão", "K", "conexao_termometro"),
      rectangular(
        "dT_thv",
        "Tensões termoelétricas parasitas",
        "K",
        "termoeletrica_termometro",
      ),
      rectangular(
        "dT_htd",
        "Dissipação de calor do termômetro padrão",
        "K",
        "dissipacao_termometro",
      ),
      rectangular(
        "dT_sht",
        "Autoaquecimento do termômetro padrão",
        "K",
        "autoaquecimento_termometro",
      ),
      rectangular(
        "dT_hys",
        "Histerese do termômetro padrão",
        "K",
        "histerese_termometro",
      ),
      rectangular(
        "dT_inho",
        "Inomogeneidade espacial da temperatura na câmara",
        "K",
        "inomogeneidade_t",
      ),
      rectangular("dT_rad", "Influência da radiação", "K", "radiacao"),
      rectangular(
        "dT_insta",
        "Instabilidade temporal da temperatura na câmara",
        "K",
        "instabilidade_t",
      ),
    ],
  },
  {
    key: "ponto_orvalho_camara",
    label: "Ponto de orvalho na câmara (T_d,S)",
    scope: ROW_SCOPE,
    measurand: "Td_S",
    expression:
      "Td_i + dTd_cal + dTd_res + dTd_int + dTd_dri + dTd_rep + c_amb * dT_amb + c_p * dp_linha + dTd_inho + dTd_inst",
    outputUnit: "°C",
    ...COVERAGE,
    reporting: { includeInCertificate: false, role: "auxiliary" },
    quantities: [
      meanOf(
        "Td_i",
        "Média das leituras do higrômetro de ponto de orvalho",
        "°C",
        "ponto_orvalho",
        "s_orvalho",
        "n_orvalho",
      ),
      {
        symbol: "dTd_cal",
        label: "Calibração do higrômetro de ponto de orvalho",
        unit: "K",
        source: fromColumn("correcao_espelho"),
        uncertainty: {
          kind: "normal",
          expandedUncertainty: "incerteza_espelho",
          coverageFactor: "k_espelho",
        },
      },
      rectangular(
        "dTd_res",
        "Resolução do higrômetro de ponto de orvalho",
        "K",
        "resolucao_espelho / 2",
      ),
      rectangular(
        "dTd_int",
        "Interpolação entre os pontos de calibração",
        "K",
        "interpolacao_espelho",
      ),
      rectangular(
        "dTd_dri",
        "Deriva do higrômetro de ponto de orvalho",
        "K",
        "deriva_espelho",
      ),
      rectangular(
        "dTd_rep",
        "Repetibilidade do higrômetro de ponto de orvalho",
        "K",
        "repetibilidade_espelho",
      ),
      exactly(
        "c_amb",
        "Dependência da temperatura ambiente do cabeçote",
        "K/K",
        "coef_ambiente_espelho",
      ),
      rectangular(
        "dT_amb",
        "Temperatura ambiente do cabeçote",
        "K",
        "faixa_ambiente_espelho",
      ),
      exactly(
        "c_p",
        "Sensibilidade do ponto de orvalho à pressão",
        "K/mbar",
        "sensibilidade_pressao",
      ),
      {
        symbol: "dp_linha",
        label: "Perda de pressão na linha de amostragem",
        unit: "mbar",
        source: fromInput("perda_pressao"),
        uncertainty: {
          kind: "rectangular",
          halfWidth: "incerteza_perda_pressao",
        },
      },
      rectangular(
        "dTd_inho",
        "Inomogeneidade espacial do ponto de orvalho na câmara",
        "K",
        "inomogeneidade_td",
      ),
      rectangular(
        "dTd_inst",
        "Instabilidade temporal do ponto de orvalho na câmara",
        "K",
        "instabilidade_td",
      ),
    ],
  },
  {
    key: "ur_camara",
    label: "UR de referência na câmara (U_w,S)",
    scope: ROW_SCOPE,
    measurand: "Uw_S",
    expression: `${relativeHumidity("Td_S", "T_S", "G")} + dU_formula`,
    outputUnit: "%rh",
    ...COVERAGE,
    reporting: { includeInCertificate: false, role: "auxiliary" },
    quantities: [
      linked("T_S", "Temperatura do gás na câmara", "temperatura_gas"),
      linked("Td_S", "Ponto de orvalho na câmara", "ponto_orvalho_camara"),
      frostOnMirror,
      formulaError,
    ],
  },
  {
    key: "erro_ur",
    label: "Erro de indicação de UR (E)",
    scope: ROW_SCOPE,
    measurand: "E",
    expression: `U_i + dU_res + dU_hys - (${relativeHumidity("Td_S", "(T_S + dT_htd_x + dT_sht_x)", "G")} + dU_formula)`,
    outputUnit: "%rh",
    ...COVERAGE,
    reporting: { includeInCertificate: true, role: "primary_result" },
    quantities: [
      meanOf(
        "U_i",
        "Média das indicações do instrumento",
        "%rh",
        "leitura_ur",
        "s_ur",
        "n_ur",
      ),
      rectangular(
        "dU_res",
        "Resolução da indicação do instrumento",
        "%rh",
        "resolucao_ur / 2",
      ),
      rectangular(
        "dU_hys",
        "Histerese do instrumento",
        "%rh",
        "abs(histerese_ur) / 2",
      ),
      rectangular(
        "dT_htd_x",
        "Dissipação de calor do sensor do instrumento",
        "K",
        "dissipacao_item",
      ),
      rectangular(
        "dT_sht_x",
        "Autoaquecimento do sensor do instrumento",
        "K",
        "autoaquecimento_item",
      ),
      linked("T_S", "Temperatura do gás na câmara", "temperatura_gas"),
      linked("Td_S", "Ponto de orvalho na câmara", "ponto_orvalho_camara"),
      frostOnMirror,
      formulaError,
    ],
  },
];

const validations = [
  {
    key: "camada_informada",
    leftExpression: "min(geada_ponto)",
    operator: ">=",
    rightExpression: "0",
    severity: "error",
    message:
      "Há ponto de orvalho abaixo de 0 °C: informe se o espelho tinha orvalho, água (1), ou geada, gelo (2). A pressão de vapor de cada fase tem a sua equação, e a errada desloca a UR de referência em alguns por cento.",
  },
  {
    key: "camada_valida",
    leftExpression: "max(geada_ponto)",
    operator: "<=",
    rightExpression: "1",
    severity: "error",
    message: "A camada no espelho é 1 (orvalho, água) ou 2 (geada, gelo).",
  },
];

const certificateContent = {
  procedureCode: "—",
  referenceStandards: ["DKD-R 5-8:2019", "EA-4/02 M:2022"],
  certifiedValuesDisplay: "hidden",
  uncertaintyBudgetDisplay: "full",
  sections: [
    {
      kind: "paragraphs",
      title: "MÉTODO",
      paragraphs: [
        "O instrumento é calibrado por comparação em câmara climática, junto de um termômetro padrão e de um higrômetro de ponto de orvalho padrão, segundo o guia DKD-R 5-8. A UR de referência é calculada da temperatura do gás e do ponto de orvalho na câmara, corrigidos pelos certificados dos padrões e, no ponto de orvalho, pela perda de pressão na linha de amostragem, com a equação de pressão de vapor de saturação sobre água na escala ITS-90 (Hardy, 1998): UR = 100 · e_w(T_d) / e_w(T). O erro de indicação é E = UR indicada − UR de referência. Abaixo de 0 °C de ponto de orvalho o espelho pode ter orvalho ou geada; o operador informa qual, e a pressão de vapor do numerador é a de Hardy sobre água ou sobre gelo, e_i(T_f), conforme a camada (DKD-R 5-8, 5.3.3); a UR é relativa à saturação sobre água.",
      ],
    },
    {
      kind: "definition_list",
      title: "CONVENÇÕES",
      items: [
        {
          term: "e_w",
          definition:
            "Pressão de vapor de saturação sobre água (Hardy, 1998, escala ITS-90).",
        },
        { term: "T", definition: "Temperatura do gás na câmara." },
        { term: "T_d", definition: "Ponto de orvalho na câmara." },
        {
          term: "E",
          definition: "Erro de indicação de UR (indicada − referência).",
        },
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
        "A incerteza-padrão combinada foi determinada conforme o guia DKD-R 5-8 e a EA-4/02, propagando pela equação da UR as incertezas da temperatura do gás e do ponto de orvalho na câmara (média das leituras dos padrões, certificados, resolução, interpolação, deriva e demais influências dos padrões, homogeneidade espacial e estabilidade temporal da câmara, radiação, dependência ambiente e perda de pressão do higrômetro de ponto de orvalho) e somando a incerteza da equação de pressão de vapor e as contribuições do instrumento (média das leituras, resolução, histerese, dissipação de calor e autoaquecimento).",
        "A incerteza expandida é U = k·u_c, com o fator de abrangência k determinado a partir dos graus de liberdade efetivos (Welch–Satterthwaite) e da distribuição t-Student para uma probabilidade de abrangência de aproximadamente 95,45 % (EA-4/02 Apêndice E). Com muitas leituras k é 2,00, o fator que o DKD-R 5-8 usa; com poucas leituras k aumenta, como o guia pede para dez leituras ou menos.",
        "A histerese do instrumento só entra quando a sequência de calibração a examina (pontos ascendentes e descendentes); a sequência usada é a informada no certificado.",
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

const DKD_CHAMBER_ROW = {
  ur_nominal: 80,
  temperatura: 19.95,
  s_temperatura: "0.07745966692414833770358530799564800",
  n_temperatura: 60,
  correcao_termometro: -0.01,
  incerteza_termometro: 0.02,
  k_termometro: 2,
  ponto_orvalho: 16.19,
  s_orvalho: "0.07745966692414833770358530799564800",
  n_orvalho: 60,
  correcao_espelho: -0.02,
  incerteza_espelho: 0.05,
  k_espelho: 2,
  inomogeneidade_t: 0.2,
  instabilidade_t: 0.1,
  radiacao: 0.05,
  inomogeneidade_td: 0.05,
  instabilidade_td: 0.1,
  leitura_ur: 79.9,
  s_ur: "0.3098386676965933508143412319825920",
  n_ur: 60,
  histerese_ur: 0,
};

const DKD_CHAMBER_SCALARS = {
  camada_espelho: 0,
  resolucao_termometro: 0.01,
  interpolacao_termometro: 0.02,
  deriva_termometro: 0.01,
  conexao_termometro: 0.001,
  termoeletrica_termometro: 0.001,
  dissipacao_termometro: 0,
  autoaquecimento_termometro: 0.03,
  histerese_termometro: 0.01,
  resolucao_espelho: 0.01,
  interpolacao_espelho: 0.02,
  deriva_espelho: 0.05,
  repetibilidade_espelho: 0.05,
  coef_ambiente_espelho: 0.005,
  faixa_ambiente_espelho: 5,
  perda_pressao: 5,
  incerteza_perda_pressao: 1,
  sensibilidade_pressao: 0.0156,
  resolucao_ur: 0.1,
  dissipacao_item: 0,
  autoaquecimento_item: 0.1,
  aproximacao_formula: 0.1,
};

const previewScenarios: readonly MethodPreviewScenario[] = [
  {
    key: "camara_80ur_dkd_r_5_8",
    label:
      "DKD-R 5-8, Apêndice A, câmara climática: 80 %rh a 20 °C, 60 leituras de cada instrumento",
    inputs: {
      pontos_umidade: [DKD_CHAMBER_ROW],
      ...DKD_CHAMBER_SCALARS,
    },
    expected: {
      formulas: { ur_referencia: ["79.28380172379368"] },
      measurementModels: {
        erro_ur: {
          estimate: ["0.6161982762063191"],
          standardUncertainty: ["0.8394578025143125"],
          effectiveDegreesOfFreedom: ["1962302.815534223"],
          coverageFactor: ["2.000003717918335"],
          expandedUncertainty: ["1.67891872606418"],
        },
      },
    },
  },
  {
    key: "camara_80ur_tres_leituras",
    label:
      "O mesmo ponto com três leituras do instrumento e desvio-padrão de 1,2 %rh: k sai da distribuição t",
    inputs: {
      pontos_umidade: [{ ...DKD_CHAMBER_ROW, s_ur: 1.2, n_ur: 3 }],
      ...DKD_CHAMBER_SCALARS,
    },
    expected: {
      formulas: { ur_referencia: ["79.28380172379368"] },
      measurementModels: {
        erro_ur: {
          estimate: ["0.6161982762063191"],
          standardUncertainty: ["1.087699132206217"],
          effectiveDegreesOfFreedom: ["12.15015612878162"],
          coverageFactor: ["2.231351317083424"],
          expandedUncertainty: ["2.427038891238841"],
        },
      },
    },
  },
];

const governance: MetrologyGovernance = {
  summary:
    "Calibração de higrômetro em umidade relativa por comparação em câmara climática contra termômetro padrão e higrômetro de ponto de orvalho padrão, como o guia DKD-R 5-8 a descreve; o orçamento reproduz o exemplo de câmara climática do seu Apêndice A. A orientação da Cgcre para temperatura e umidade (DOQ-CGCRE-009) pede câmara climática ou gerador de umidade e não traz exemplo de umidade. RASCUNHO pendente de revisão metrológica.",
  measurand:
    "E = UR indicada − UR de referência; UR de referência = 100·e_w(T_d,S)/e_w(T_S), com T_S e T_d,S a temperatura do gás e o ponto de orvalho na câmara (DKD-R 5-8)",
  model: "gum_measurement_model",
  sources: [
    {
      title: "DKD-R 5-8",
      edition: "10/2019, revisão 0 (PTB, DOI 10.7795/550.20190214EN)",
      section:
        "Apêndice A, calibração em câmara climática (Tabelas 4 a 7); dispositivo de calibração; itens eletrônicos; sequências de calibração",
      url: "https://oar.ptb.de/files/download/681c524253218de84f08e7a9",
    },
    {
      title: "DOQ-CGCRE-009",
      edition: "revisão 07 (abr/2020)",
      section:
        "higrômetros calibrados em câmara climática ou gerador de umidade; higrômetro de condensação como referência; avaliação da distribuição e estabilidade da câmara",
      url: "https://www.gov.br/cdtn/pt-br/centrais-de-conteudo/documentos-cgcre-abnt-nbr-iso-iec-17025/doq-cgcre-9/view",
    },
    {
      title:
        "Hardy, ITS-90 formulations for vapor pressure, frostpoint temperature, dewpoint temperature, and enhancement factors in the range −100 to +100 °C",
      edition: "Third International Symposium on Humidity & Moisture, 1998",
      section:
        "pressão de vapor de saturação sobre água, coeficientes ITS-90 g0 a g7",
      url: "https://rhs.com/wp-content/uploads/2025/03/White_Paper_Wexler_Hardy_ITS-90-FORMULATIONS.pdf",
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
      ref: "DKD-R 5-8, Apêndice A (modelo)",
      note: "O guia calcula em quatro passos, cada um com seu orçamento: a temperatura do gás na câmara (Tabela 4), o ponto de orvalho na câmara (Tabela 5), a UR de referência calculada dos dois (Tabela 6) e o erro de indicação do instrumento (Tabela 7). O método tem um modelo de medição por passo, e os dois últimos leem os anteriores: o motor os avalia juntos, com as covariâncias, de modo que a incerteza do erro é a propagação de todas as contribuições de base.",
    },
    {
      ref: "DKD-R 5-8 (câmara climática)",
      note: "A homogeneidade espacial e a estabilidade temporal da câmara entram em separado para a temperatura e para o ponto de orvalho, cada uma retangular com a maior diferença ao ponto de referência no volume de calibração e a maior variação em 30 min após o regime; a radiação entra pela diferença entre termômetros de emissividades diferentes. São valores da caracterização da câmara, por ponto.",
    },
    {
      ref: "DKD-R 5-8 (padrões)",
      note: "Termômetro padrão: média das leituras (Tipo A), certificado (correção e U/k), resolução, interpolação entre pontos de calibração, deriva, técnica de conexão, tensões termoelétricas, dissipação de calor, autoaquecimento e histerese. Higrômetro de ponto de orvalho: média, certificado, resolução, interpolação, deriva, repetibilidade, dependência da temperatura ambiente do cabeçote e perda de pressão na linha de amostragem, corrigida e com sua incerteza.",
    },
    {
      ref: "DKD-R 5-8 e Hardy (1998) (equação da UR)",
      note: "A UR de referência é 100·e_w(T_d)/e_w(T), com a equação de pressão de vapor de saturação sobre água de Wexler com os coeficientes ITS-90 de Hardy (1998). Com ela o exemplo do guia dá 79,28 %rh, como a Tabela 6 imprime; a fórmula de Magnus que o método usava dava 79,31 %rh. O fator de intensificação se cancela na razão quando a pressão é a mesma (o guia o despreza pela mesma razão). A incerteza da equação e o arredondamento da UR calculada entram como um termo retangular, 0,1 %rh no exemplo do guia. As sensibilidades são as derivadas da equação no ponto: 4,91 e 5,06 %rh/K a 19,94 °C, onde o guia imprime 4,92 %rh/K para a temperatura, tomada a 20 °C; as contribuições (0,66 e 0,42 %rh) são as do guia.",
    },
    {
      ref: "DKD-R 5-8 (temperaturas correlacionadas)",
      note: "No método a temperatura do gás e o ponto de orvalho vêm de dois instrumentos independentes, como no guia. Quando um mesmo termômetro, ou uma mesma calibração, entra nas duas medições, o termo comum é uma grandeza que os dois modelos compartilham (o editor de modelos permite declará-la compartilhada), e a covariância das duas temperaturas entra na UR de referência.",
    },
    {
      ref: "DKD-R 5-8 (instrumento)",
      note: "Do instrumento entram a média das leituras (Tipo A, com o número de leituras), a resolução, a histerese (meia-largura igual à metade da diferença entre as indicações descendente e ascendente, quando a sequência a examina; zero nas sequências que não a examinam), a dissipação de calor e o autoaquecimento do sensor, estes dois propagados pela sensibilidade da UR à temperatura.",
    },
    {
      ref: "DKD-R 5-8 e EA-4/02 (fator de abrangência)",
      note: "O guia toma k = 2 com 60 leituras de cada instrumento e diz que, com dez leituras ou menos, pode ser preciso um fator da distribuição t. Com as leituras como dados, um k = 2 fixo deixa de valer para poucas leituras (EA-4/02); o método declara a probabilidade de 95,45 % e a regra truncada, e k sai da distribuição t nos graus de liberdade efetivos: 2,00 no exemplo do guia, maior com três leituras.",
    },
    {
      ref: "EA-4/02 e NIT-DICLA-021 (graus de liberdade de k)",
      note: "Regra declarada para os graus de liberdade do fator de abrangência: truncada. O k da distribuição t é tomado nos graus de liberdade efetivos truncados para o inteiro imediatamente inferior, como a EA-4/02 e a NIT-DICLA-021 prescrevem para a leitura da sua tabela de fatores de abrangência e como o GUM admite; o certificado imprime esse inteiro. Este método foi escrito para laboratórios acreditados sob as regras da EA ou da Cgcre; fora delas, o GUM também admite a regra fracionária, que o laboratório pode declarar no método.",
    },
  ],
  verificarItems: [
    {
      ref: "DKD-R 5-8 (câmara climática)",
      item: "VALORES a informar por ponto: a inomogeneidade espacial e a instabilidade temporal da temperatura e do ponto de orvalho e a influência da radiação, da caracterização da câmara no volume de calibração. Não use os valores do exemplo.",
      severity: "action",
      fieldKeys: [
        "inomogeneidade_t",
        "instabilidade_t",
        "radiacao",
        "inomogeneidade_td",
        "instabilidade_td",
      ],
    },
    {
      ref: "DKD-R 5-8 (padrões)",
      item: "As correções e as incertezas expandidas dos padrões vêm dos seus certificados no ponto; os termos de resolução, interpolação, deriva e demais influências dos padrões vêm do histórico e da investigação do laboratório.",
      severity: "action",
      fieldKeys: [
        "correcao_termometro",
        "incerteza_termometro",
        "correcao_espelho",
        "incerteza_espelho",
        "deriva_termometro",
        "deriva_espelho",
      ],
    },
    {
      ref: "DKD-R 5-8 (instrumento)",
      item: "Autoaquecimento e dissipação de calor do sensor: determine-os como o guia descreve (leituras logo após ligar e após 30 min, ou em vazões diferentes; retirada gradual do sensor). Com o sensor e 1 m de cabo dentro da câmara, a dissipação pode ser zero.",
      severity: "action",
      fieldKeys: ["autoaquecimento_item", "dissipacao_item"],
    },
    {
      ref: "DKD-R 5-8 (sequências)",
      item: "Histerese: informe a diferença entre as indicações descendente e ascendente quando a sequência a examina; com a média das duas direções como indicação, a metade dessa diferença entra como meia-largura retangular. Nas sequências sem retorno, informe 0 e declare a sequência no certificado.",
      severity: "info",
      fieldKeys: ["histerese_ur", "leitura_ur"],
    },
    {
      ref: "Hardy (1998)",
      item: "Com o espelho entre −36 °C e 0 °C pode haver nele orvalho (água super-resfriada) ou geada (gelo): informe a camada (1 ou 2), e a UR de referência usa a equação de Hardy sobre água ou sobre gelo conforme ela, sempre relativa à saturação sobre água. Garanta a fase no espelho (por exemplo, resfriando-o abaixo de −36 °C e sem passar de 0 °C depois) ou some ao orçamento o erro possível.",
      severity: "action",
      fieldKeys: ["ponto_orvalho", "temperatura", "camada_espelho"],
    },
    {
      item: "O campo procedureCode usa um traço (—) como espaço reservado; defina o código do procedimento do laboratório no conteúdo do certificado.",
      severity: "action",
    },
  ],
  omittedComponents: [
    {
      ref: "DKD-R 5-8 (orvalho ou geada)",
      component:
        "Erro possível da equação quando a fase no espelho não pode ser garantida",
      appliesWhen:
        "ponto de orvalho entre −36 °C e 0 °C sem procedimento que garanta a fase",
    },
    {
      ref: "DKD-R 5-8 (gerador de umidade)",
      component:
        "Referência por gerador de duas pressões ou de fluxos misturados, ou por padrões de trabalho de UR, com os termos próprios de cada um (Apêndice A, segundo e terceiro exemplos)",
      appliesWhen:
        "calibração fora de câmara climática com termômetro e higrômetro de ponto de orvalho",
    },
    {
      ref: "DKD-R 5-8 (pressão absoluta)",
      component:
        "Pressão absoluta nos fatores de intensificação, que o guia despreza por suas sensibilidades muito pequenas",
      appliesWhen:
        "pressões diferentes no espelho e na câmara além da perda de pressão corrigida",
    },
    {
      ref: "DKD-R 5-8 (sinais analógicos)",
      component:
        "Multímetro e escala de um instrumento com saída analógica (4 mA a 20 mA, 0 V a 10 V)",
      appliesWhen: "instrumento lido pela saída analógica",
    },
  ],
  workedExample: {
    scenarioKey: "camara_80ur_dkd_r_5_8",
    provenance: "cited_guide_table",
    source:
      "DKD-R 5-8 (10/2019), Apêndice A, calibração em câmara climática a 80 %rh e 20 °C, Tabelas 4 a 7; os dígitos que o guia imprime (temperatura, ponto de orvalho, UR de referência, suas incertezas, o erro, u e U) são conferidos com a referência independente packages/method-templates/reference/independent-reference.py",
    expected: {
      "erro_ur.estimate": "0.6161982762063191",
    },
  },
  reviewStatus: "draft_pending_revalidation",
};

export const humidityMagnusTemplate = defineTemplate({
  key: "humidity-magnus",
  templateVersion: 5,
  discipline: "humidity",
  citations: [
    "DKD-R 5-8:2019",
    "DOQ-CGCRE-009 rev. 07",
    "Hardy 1998",
    "EA-4/02",
  ],
  assetTypeSlug: HYGROMETER_ASSET_TYPE_SLUG,
  source: {
    name: METHOD_NAME,
    description: methodDescription,
    dataFields,
    formulas,
    measurementModels,
    validations,
    certificateContent,
    previewScenarios,
    governance,
  },
  translations: humidityMagnusTranslations,
});
