const guidePoints = [
  {
    carga_nominal: "150",
    valor_padrao: "149.9999",
    composicao: "100 g + 50 g",
    divisao: "0.0001",
    incerteza_padrao_pesos: "0.00004",
    efeito_empuxo: "0.0023036",
    deriva_pesos: "0.0001",
    leituras: ["150.0007025", "150.0009", "150.0010975"],
  },
  {
    carga_nominal: "220",
    valor_padrao: "220.0001",
    composicao: "200 g + 20 g",
    divisao: "0.0001",
    incerteza_padrao_pesos: "0.000062",
    efeito_empuxo: "0.0033948",
    deriva_pesos: "0.000155",
    leituras: ["220.0012025", "220.0014", "220.0015975"],
  },
];

const REPEATABILITY_TEST = [
  "100.00076",
  "100.00024",
  "100.0006",
  "100.0004",
  "100.0005",
];

function repeatabilityReadings(prefix: string): Record<string, string> {
  return Object.fromEntries(
    REPEATABILITY_TEST.map((reading, index) => [
      `${prefix}_${index + 1}`,
      reading,
    ]),
  );
}

export function guideInputs() {
  return {
    pontos_indicacao: guidePoints.map(({ leituras, ...point }) => ({
      ...point,
      antes_leitura_1: leituras[0],
      antes_leitura_2: leituras[1],
      antes_leitura_3: leituras[2],
      apos_leitura_1: leituras[0],
      apos_leitura_2: leituras[1],
      apos_leitura_3: leituras[2],
    })),
    repetibilidade: [
      {
        condicao: "100 g",
        ...repeatabilityReadings("leitura"),
        ...repeatabilityReadings("apos_leitura"),
      },
    ],
    excentricidade: [
      "100.0006",
      "100.0004",
      "100.0005",
      "100.0006",
      "100.0005",
    ].map((reading, index) => ({
      posicao: ["A", "B", "C", "D", "E"][index],
      antes: reading,
      apos: reading,
    })),
    divisao_zero: "0.0001",
    carga_excentricidade: "100",
  };
}
