import { plainDecimalText } from "@calibra-facil/shared/decimal";
import {
  nominalMassInMilligrams,
  oimlR111MaximumPermissibleErrorMg,
} from "@calibra-facil/shared/oiml-r111";

import type { DemoTemplateKey } from "./methods";
import type { StandardKey } from "./standards";
import type { Rng } from "./prng";
import type { PlannedJob } from "./job-plan";

export type ExecutionData = {
  data: Record<string, unknown>;
  standardKeys: StandardKey[];
};

type Specs = Readonly<Record<string, string | number>>;

function num(specs: Specs, key: string, fallback: number): number {
  const value = specs[key];
  return typeof value === "number" ? value : fallback;
}

export function decimalsOf(resolution: number): number {
  if (!Number.isFinite(resolution) || resolution <= 0) return 0;
  let places = 0;
  let scaled = resolution;
  while (Math.abs(scaled - Math.round(scaled)) > 1e-9 && places < 9) {
    scaled *= 10;
    places += 1;
  }
  return places;
}

export function roundTo(value: number, resolution: number): number {
  const step = resolution > 0 ? resolution : 1e-9;
  const rounded = Math.round(value / step) * step;
  return Number(rounded.toFixed(decimalsOf(resolution)));
}

function isPerfectSquare(value: bigint): boolean {
  if (value < 0n) return false;
  if (value < 2n) return true;
  let low = 1n;
  let high = value;
  while (low <= high) {
    const mid = (low + high) / 2n;
    const square = mid * mid;
    if (square === value) return true;
    if (square < value) low = mid + 1n;
    else high = mid - 1n;
  }
  return false;
}

export function hasExactStandardDeviation(
  readings: number[],
  resolution: number,
): boolean {
  const n = BigInt(readings.length);
  const counts = readings.map((value) =>
    BigInt(Math.round(value / resolution)),
  );
  const sum = counts.reduce((total, count) => total + count, 0n);
  const sumSquares = counts.reduce((total, count) => total + count * count, 0n);
  const scaled = n * (n - 1n) * (n * sumSquares - sum * sum);
  return isPerfectSquare(scaled);
}

export function withSpread(readings: number[], resolution: number): number[] {
  if (readings.length < 2) return readings;
  const copy = [...readings];
  const last = copy.length - 1;
  for (
    let attempt = 0;
    attempt < 12 && hasExactStandardDeviation(copy, resolution);
    attempt += 1
  ) {
    copy[last] = roundTo(
      (copy[last] ?? 0) + (attempt % 2 === 0 ? 1 : -2) * resolution,
      resolution,
    );
  }
  return copy;
}

const LOAD_LADDER_G = [
  1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000,
];

export function e2MpeMg(nominalG: number): number {
  const nominalMg = nominalMassInMilligrams(nominalG, "g");
  const mpe =
    nominalMg === null
      ? null
      : oimlR111MaximumPermissibleErrorMg(nominalMg, "E2");
  if (mpe === null) {
    throw new Error(`${nominalG} g has no OIML R 111 class E2 error`);
  }
  return Number(plainDecimalText(mpe));
}

export function weighingLoads(capacityG: number): number[] {
  return LOAD_LADDER_G.filter((load) => load <= capacityG).slice(-5);
}

function weighingStandard(capacityG: number): {
  standardKey: StandardKey;
  uncertaintyFactor: number;
} {
  if (capacityG <= 620)
    return { standardKey: "pesos-e2", uncertaintyFactor: 1 };
  if (capacityG <= 6200)
    return { standardKey: "pesos-f1", uncertaintyFactor: 3.1 };
  return { standardKey: "pesos-m1", uncertaintyFactor: 31 };
}

function buildWeighing(specs: Specs, rng: Rng): ExecutionData {
  const capacity = num(specs, "capacity", 220);
  const resolution = num(specs, "resolution", 0.0001);
  const { standardKey, uncertaintyFactor } = weighingStandard(capacity);
  const eccentricityLoad =
    LOAD_LADDER_G.filter((load) => load <= capacity / 3).pop() ?? 1;
  const bias = rng.normal(0, 0.8) * resolution;

  const rows = weighingLoads(capacity).map((nominal, index) => {
    const correction = ((index % 3) - 1) * 1.2e-7;
    const reference = Number((nominal * (1 + correction)).toFixed(7));
    const error = bias + rng.normal(0, 0.5 * resolution);
    const indication = roundTo(reference + error, resolution);
    return {
      carga_nominal: nominal,
      m_ref: reference,
      indicacao: indication,
      incerteza_padrao: Number(
        (((e2MpeMg(nominal) / 3) * uncertaintyFactor) / 1000).toPrecision(3),
      ),
      k_referencia: 2,
      resolucao: resolution,
      u_empuxo: Number(
        (nominal * 8.9e-6 * Math.min(uncertaintyFactor, 1)).toPrecision(3),
      ),
      deriva: Number((nominal * 6.25e-7 * uncertaintyFactor).toPrecision(3)),
    };
  });
  const repeatabilityLoad = rows.at(-1)?.carga_nominal ?? capacity;
  const repeatabilityIndication = roundTo(repeatabilityLoad + bias, resolution);
  const readings = withSpread(
    Array.from({ length: 5 }, () =>
      roundTo(
        repeatabilityIndication + rng.normal(0, 0.45 * resolution),
        resolution,
      ),
    ),
    resolution,
  );
  const centre = roundTo(eccentricityLoad + bias, resolution);
  const positions = ["2", "3", "4", "5"].map((posicao) => ({
    posicao,
    indicacao: roundTo(centre + rng.normal(0, 1.1) * resolution, resolution),
  }));

  return {
    data: {
      pontos_pesagem: rows,
      repetibilidade: [
        {
          carga: `${repeatabilityLoad} g`,
          leitura_1: readings[0],
          leitura_2: readings[1],
          leitura_3: readings[2],
          leitura_4: readings[3],
          leitura_5: readings[4],
        },
      ],
      excentricidade: positions,
      indicacao_centro: centre,
      carga_excentricidade: eccentricityLoad,
    },
    standardKeys: [standardKey],
  };
}

const DC_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0.1, 2.2e-6],
  [1, 9e-6],
  [10, 4e-5],
  [100, 3.2e-4],
];

export function displayDigitsResolution(displayDigits: unknown): number {
  const wholeDigits =
    typeof displayDigits === "string" ? Number.parseInt(displayDigits, 10) : 4;
  if (!Number.isInteger(wholeDigits)) return 1e-4;
  return 10 ** -Math.min(Math.max(wholeDigits, 3), 6);
}

function buildElectrical(specs: Specs, rng: Rng): ExecutionData {
  const base = displayDigitsResolution(specs.displayDigits);
  const bias = rng.normal(0, 1.5) * base;
  const rows = DC_POINTS.map(([reference, uncertainty]) => {
    const resolution = Math.max(base * Math.max(reference, 1), base);
    const readings = withSpread(
      Array.from({ length: 3 }, () =>
        roundTo(
          reference + bias * reference + rng.normal(0, 1.2 * resolution),
          resolution,
        ),
      ),
      resolution,
    );
    return {
      valor_referencia: reference,
      incerteza_referencia: uncertainty,
      k_referencia: 2,
      resolucao: resolution,
      leitura_1: readings[0],
      leitura_2: readings[1],
      leitura_3: readings[2],
    };
  });
  return { data: { pontos_tensao: rows }, standardKeys: ["calibrador"] };
}

function buildForce(specs: Specs, rng: Rng): ExecutionData {
  const capacity = num(specs, "capacity", 5000);
  const resolution = num(specs, "resolution", 1);
  const bias = rng.normal(0, 0.002);
  const rows = [0.2, 0.4, 0.6, 0.8, 1].map((fraction) => {
    const reference = roundTo(capacity * fraction, resolution);
    const readings = withSpread(
      Array.from({ length: 3 }, () =>
        roundTo(
          reference * (1 + bias) +
            rng.normal(0, Math.max(resolution, reference * 0.0006)),
          resolution,
        ),
      ),
      resolution,
    );
    return {
      valor_referencia: reference,
      incerteza_referencia: Number((reference * 0.0005 + 0.05).toPrecision(3)),
      k_referencia: 2,
      resolucao_zero: resolution,
      resolucao: resolution,
      u_aproximacao: 0,
      leitura_1: readings[0],
      leitura_2: readings[1],
      leitura_3: readings[2],
    };
  });
  return {
    data: {
      pontos_forca: rows,
      deriva_padrao: 0.02,
      coef_temperatura_padrao: 0.001,
      diferenca_temperatura: 1,
    },
    standardKeys: ["celula-carga"],
  };
}

function buildFrequency(specs: Specs, rng: Rng): ExecutionData {
  const rangeMax = num(specs, "rangeMax", 99999);
  const resolution = num(specs, "resolution", 1);
  const bias = rng.normal(0, 0.0004);
  const rows = [100, 500, 1500, 3000, 10000]
    .filter((rpm) => rpm <= rangeMax)
    .map((reference) => {
      const readings = withSpread(
        Array.from({ length: 3 }, () =>
          roundTo(
            reference * (1 + bias) +
              rng.normal(0, Math.max(resolution * 0.6, reference * 0.0002)),
            resolution,
          ),
        ),
        resolution,
      );
      return {
        valor_referencia: reference,
        incerteza_referencia: Number(
          (reference * 0.0001 + 0.02).toPrecision(3),
        ),
        k_referencia: 2,
        resolucao: resolution,
        deriva_padrao: 0,
        u_resolucao_referencia: 0,
        leitura_1: readings[0],
        leitura_2: readings[1],
        leitura_3: readings[2],
      };
    });
  return { data: { pontos_rotacao: rows }, standardKeys: ["tacometro"] };
}

export function buildExecutionData(
  templateKey: DemoTemplateKey,
  specs: Specs,
  rng: Rng,
): ExecutionData {
  switch (templateKey) {
    case "weighing-instrument":
      return buildWeighing(specs, rng);
    case "electrical-indication":
      return buildElectrical(specs, rng);
    case "force-indication":
      return buildForce(specs, rng);
    case "frequency-indication":
      return buildFrequency(specs, rng);
  }
}

const EXECUTION_ATTEMPTS = 12;

export function slotEnvironment(rng: Rng): {
  temperature: string;
  humidity: string;
  pressure: string;
} {
  return {
    temperature: rng.normal(22.3, 0.5).toFixed(1),
    humidity: rng.normal(48, 3.5).toFixed(0),
    pressure: rng.normal(1013, 4).toFixed(0),
  };
}

export function* executionAttempts(
  planned: Pick<PlannedJob, "templateKey" | "final" | "filledPoints">,
  specs: Specs,
  rng: Rng,
): Generator<Record<string, unknown>> {
  for (let attempt = 0; attempt < EXECUTION_ATTEMPTS; attempt += 1) {
    yield limitRows(
      buildExecutionData(planned.templateKey, specs, rng).data,
      planned,
    );
  }
}

export function limitRows(
  data: Record<string, unknown>,
  planned: Pick<PlannedJob, "final" | "filledPoints">,
): Record<string, unknown> {
  const key = Object.keys(data)[0];
  const rows = key ? data[key] : undefined;
  if (
    planned.final === "IN_PROGRESS" &&
    planned.filledPoints &&
    key &&
    Array.isArray(rows)
  ) {
    return { ...data, [key]: rows.slice(0, planned.filledPoints) };
  }
  return data;
}
