import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { decimalSeparator } from "@calibra-facil/shared/format";

export const COVERAGE_PROBABILITY = 0.9545;

export const REPEATABILITY_DOF = 4;

export const EXAMPLE_INPUTS = {
  standardCoverageFactor: 2,
  resolution: 0.0001,
  eccentricityLoad: 50,
} as const;

export type ExamplePoint = {
  nominal: number;
  mRef: number;
  indication: number;
  repeatability: readonly [number, number, number, number, number];
  standardExpanded: number;
  eccentricity: number;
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
    repeatability: [10, 9.9999, 10, 10, 10],
    standardExpanded: 2.67e-5,
    eccentricity: 0.0002,
    buoyancy: 8.9e-5,
    drift: 3.6e-6,
    error: 0.0012,
    uRepeatability: 0.044721359549995794,
    uc: 0.10914294525987468,
    veff: 141.9000919133063,
    k: 2.0178880637138397,
    expanded: 0.22023824647847412,
  },
  {
    nominal: 20,
    mRef: 20,
    indication: 20,
    repeatability: [20, 20.0001, 20, 20, 20],
    standardExpanded: 3.33e-5,
    eccentricity: 0,
    buoyancy: 0.000178,
    drift: 7.2e-6,
    error: 0,
    uRepeatability: 0.044721359549995794,
    uc: 0.1888907863466788,
    veff: 1273.043073406684,
    k: 2.001968206236136,
    expanded: 0.3781533487169938,
  },
  {
    nominal: 50,
    mRef: 50.000006,
    indication: 49.9999,
    repeatability: [49.9999, 49.9999, 49.9999, 49.9999, 50],
    standardExpanded: 4e-5,
    eccentricity: 0.0003,
    buoyancy: 0.000445,
    drift: 1.8e-5,
    error: -0.106,
    uRepeatability: 0.044721359549995794,
    uc: 0.45816551230608427,
    veff: 44064.57451718461,
    k: 2.0000591813151756,
    expanded: 0.916358139449755,
  },
  {
    nominal: 100,
    mRef: 99.999988,
    indication: 100,
    repeatability: [100, 100, 100.0001, 100, 100],
    standardExpanded: 5.33e-5,
    eccentricity: 0,
    buoyancy: 0.00089,
    drift: 3.6e-5,
    error: 0.012,
    uRepeatability: 0.044721359549995794,
    uc: 0.8931813305072306,
    veff: 636441.5826893306,
    k: 2.0000063720135266,
    expanded: 1.786368352377981,
  },
  {
    nominal: 200,
    mRef: 200,
    indication: 199.9999,
    repeatability: [200, 200, 199.9999, 199.9999, 199.9999],
    standardExpanded: 0.0001,
    eccentricity: 0,
    buoyancy: 0.00178,
    drift: 7.2e-5,
    error: -0.1,
    uRepeatability: 0.05477225575051661,
    uc: 1.7834659140748013,
    veff: 4496522.134889084,
    k: 2.0000029998867896,
    expanded: 3.5669371783454378,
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
    key: "u_repetibilidade",
    source: msg`Repetibilidade`,
    symbol: ["δI", "rep"],
    type: "A",
    distribution: "Normal",
    dof: REPEATABILITY_DOF,
    u: 0.044721359549995794,
  },
  {
    key: "u_res_zero",
    source: msg`Arredondamento no zero`,
    symbol: ["δI", "dig0"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.02886751345948129,
  },
  {
    key: "u_res_carga",
    source: msg`Arredondamento na carga`,
    symbol: ["δI", "digL"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.02886751345948129,
  },
  {
    key: "u_excentricidade",
    source: msg`Excentricidade`,
    symbol: ["δI", "ecc"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.011547005383792521,
  },
  {
    key: "u_referencia",
    source: msg`Padrões (certificado)`,
    symbol: ["δm", "c"],
    type: "B",
    distribution: "Normal",
    dof: Number.POSITIVE_INFINITY,
    u: 0.01335,
  },
  {
    key: "u_empuxo",
    source: msg`Empuxo do ar`,
    symbol: ["δm", "B"],
    type: "B",
    distribution: null,
    dof: Number.POSITIVE_INFINITY,
    u: 0.089,
  },
  {
    key: "u_deriva",
    source: msg`Deriva dos padrões`,
    symbol: ["δm", "D"],
    type: "B",
    distribution: null,
    dof: Number.POSITIVE_INFINITY,
    u: 0.0036,
  },
];

export function share(component: BudgetComponent, uc: number): number {
  return ((component.u * component.u) / (uc * uc)) * 100;
}

export const ENGINE_VERSION = "1.0.0";

export function fixed(value: number, digits: number): string {
  return value.toFixed(digits).replace(".", decimalSeparator());
}

export function localDecimal(text: string): string {
  return text.replace(",", decimalSeparator());
}
