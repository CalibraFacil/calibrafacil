const SQUARE_ROOT_OF_THREE_TIMES = {
  "0.000447": "0.000774226711",
  "0.000889": "0.001539793168",
  "0.001330": "0.002303627574",
  "0.001960": "0.003394819583",
} as const;

type PrintedBuoyancy = keyof typeof SQUARE_ROOT_OF_THREE_TIMES;

const H1_COLUMNS: ReadonlyArray<{
  load: string;
  reference: string;
  indication: string;
  composition: string;
  weights: string;
  drift: string;
  buoyancy: PrintedBuoyancy | null;
}> = [
  {
    load: "0",
    reference: "0",
    indication: "0",
    composition: "",
    weights: "0",
    drift: "0",
    buoyancy: null,
  },
  {
    load: "50",
    reference: "50",
    indication: "50.0004",
    composition: "50 g",
    weights: "0.000015",
    drift: "0.0000375",
    buoyancy: "0.000447",
  },
  {
    load: "100",
    reference: "99.9999",
    indication: "100.0006",
    composition: "100 g",
    weights: "0.000025",
    drift: "0.0000625",
    buoyancy: "0.000889",
  },
  {
    load: "150",
    reference: "149.9999",
    indication: "150.0009",
    composition: "100 g + 50 g",
    weights: "0.00004",
    drift: "0.0001",
    buoyancy: "0.001330",
  },
  {
    load: "220",
    reference: "220.0001",
    indication: "220.0014",
    composition: "200 g + 20 g",
    weights: "0.000062",
    drift: "0.000155",
    buoyancy: "0.001960",
  },
];

const H1_REPEATABILITY = [
  "100.0006",
  "100.0003",
  "100.0005",
  "100.0004",
  "100.0005",
];

const H1_ECCENTRICITY = [
  { posicao: "A", reading: "100.0006" },
  { posicao: "B", reading: "100.0004" },
  { posicao: "C", reading: "100.0005" },
  { posicao: "D", reading: "100.0007" },
  { posicao: "E", reading: "100.0005" },
];

function repeatabilityReadings(prefix: string): Record<string, string> {
  return Object.fromEntries(
    H1_REPEATABILITY.map((reading, index) => [
      `${prefix}_${index + 1}`,
      reading,
    ]),
  );
}

export function guideInputs(
  loads: readonly string[] = H1_COLUMNS.map((column) => column.load),
) {
  return {
    pontos_indicacao: H1_COLUMNS.filter((column) =>
      loads.includes(column.load),
    ).map((column) => ({
      carga_nominal: column.load,
      valor_padrao: column.reference,
      composicao: column.composition,
      divisao: "0.0001",
      incerteza_padrao_pesos: column.weights,
      efeito_empuxo:
        column.buoyancy === null
          ? "0"
          : SQUARE_ROOT_OF_THREE_TIMES[column.buoyancy],
      deriva_pesos: column.drift,
      antes_leitura_1: column.indication,
      antes_leitura_2: column.indication,
      antes_leitura_3: column.indication,
      apos_leitura_1: column.indication,
      apos_leitura_2: column.indication,
      apos_leitura_3: column.indication,
    })),
    repetibilidade: [
      {
        condicao: "100 g",
        ...repeatabilityReadings("leitura"),
        ...repeatabilityReadings("apos_leitura"),
      },
    ],
    excentricidade: H1_ECCENTRICITY.map(({ posicao, reading }) => ({
      posicao,
      antes: reading,
      apos: reading,
    })),
    divisao_zero: "0.0001",
    carga_excentricidade: "100",
  };
}
