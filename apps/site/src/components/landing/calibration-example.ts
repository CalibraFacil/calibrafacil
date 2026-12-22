import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { decimalSeparator } from "@calibra-facil/shared/format";

export const COVERAGE_PROBABILITY = 0.9545;

export const REPEATABILITY_DOF = 4;

export const EXAMPLE_INPUTS = {
  standardCoverageFactor: 2,
  resolution: 0.0001,
  repeatabilityLoad: 200,
  repeatability: [200, 199.9999, 200, 200, 200.0001],
  eccentricityLoad: 50,
  eccentricityCentre: 50,
  eccentricityPositions: [50, 50.0001, 49.9999, 50],
} as const;

export type ExamplePoint = {
  nominal: number;
  mRef: number;
  indication: number;
  standardExpanded: number;
  buoyancy: number;
  drift: number;
  error: number;
  uRepeatability: number;
  uc: number;
  veff: number;
  k: number;
  expanded: number;
};

export const POINTS: readonly ExamplePoint[] = [
  {
    nominal: 10,
    mRef: 9.9999988,
    indication: 10,
    standardExpanded: 0.00002,
    buoyancy: 0.000089,
    drift: 0.00000625,
    error: 0.0012,
    uRepeatability: 0.07071067811865475,
    uc: 0.12138377500034069,
    veff: 34.73461918673611,
    k: 2.0762554741250105,
    expanded: 0.25202372731441597,
  },
  {
    nominal: 20,
    mRef: 20,
    indication: 19.9999,
    standardExpanded: 0.0000267,
    buoyancy: 0.000178,
    drift: 0.0000125,
    error: -0.1,
    uRepeatability: 0.07071067811865475,
    uc: 0.19675950930006747,
    veff: 239.80757966703655,
    k: 2.010516552717545,
    expanded: 0.39558825035236733,
  },
  {
    nominal: 50,
    mRef: 50.000006,
    indication: 49.9999,
    standardExpanded: 0.0000333,
    buoyancy: 0.000445,
    drift: 0.0000313,
    error: -0.106,
    uRepeatability: 0.07071067811865475,
    uc: 0.4540140774249223,
    veff: 6798.251995989389,
    k: 2.0003702665690564,
    expanded: 0.9081962610845961,
  },
  {
    nominal: 100,
    mRef: 99.999988,
    indication: 100,
    standardExpanded: 0.0000533,
    buoyancy: 0.00089,
    drift: 0.0000625,
    error: 0.012,
    uRepeatability: 0.07071067811865475,
    uc: 0.8967230931749964,
    veff: 103455.45606281603,
    k: 2.000026609358454,
    expanded: 1.793470047576213,
  },
  {
    nominal: 200,
    mRef: 200,
    indication: 200,
    standardExpanded: 0.0001,
    buoyancy: 0.00178,
    drift: 0.000125,
    error: 0.0,
    uRepeatability: 0.07071067811865475,
    uc: 1.7877662971801804,
    veff: 1634417.3565444443,
    k: 2.0000039735030137,
    expanded: 3.5755396980551306,
  },
];

export const BUDGET_POINT = POINTS[0];

export type BudgetComponent = {
  key: string;
  source: MessageDescriptor;
  symbol: readonly [string, string];
  type: "A" | "B";
  distribution: "Normal" | "Retangular" | null;
  dof: number;
  u: number;
};

export const BUDGET: readonly BudgetComponent[] = [
  {
    key: "dI_rep",
    source: msg`Repetibilidade`,
    symbol: ["δI", "rep"],
    type: "A",
    distribution: "Normal",
    dof: REPEATABILITY_DOF,
    u: 0.07071067811865475,
  },
  {
    key: "dI_dig0",
    source: msg`Arredondamento no zero`,
    symbol: ["δI", "dig0"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.028867513459481287,
  },
  {
    key: "dI_digL",
    source: msg`Arredondamento na carga`,
    symbol: ["δI", "digL"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.028867513459481287,
  },
  {
    key: "dI_ecc",
    source: msg`Excentricidade`,
    symbol: ["δI", "ecc"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.005773502691896258,
  },
  {
    key: "m_ref",
    source: msg`Padrões (certificado)`,
    symbol: ["δm", "c"],
    type: "B",
    distribution: "Normal",
    dof: Number.POSITIVE_INFINITY,
    u: 0.01,
  },
  {
    key: "dm_B",
    source: msg`Empuxo do ar`,
    symbol: ["δm", "B"],
    type: "B",
    distribution: null,
    dof: Number.POSITIVE_INFINITY,
    u: 0.089,
  },
  {
    key: "dm_D",
    source: msg`Deriva dos padrões`,
    symbol: ["δm", "D"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.003608439182435161,
  },
];

export const ENGINE_VERSION = "1.4.0";

export function fixed(value: number, digits: number): string {
  return value.toFixed(digits).replace(".", decimalSeparator());
}

export function localDecimal(text: string): string {
  return text.replace(",", decimalSeparator());
}
