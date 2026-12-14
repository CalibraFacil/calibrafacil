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
    repeatability: [10, 10, 9.9999, 10, 10],
    standardExpanded: 2.67e-5,
    eccentricity: 0,
    buoyancy: 8.9e-5,
    drift: 3.6e-6,
    error: 0.0012,
    uRepeatability: 0.044721359549995794,
    uc: 0.10853040664563396,
    veff: 138.741287691084,
    k: 2.018280349205883,
    expanded: 0.2190447870242066,
  },
  {
    nominal: 20,
    mRef: 20,
    indication: 19.9999,
    repeatability: [20, 19.9999, 19.9999, 19.9998, 19.9999],
    standardExpanded: 3.33e-5,
    eccentricity: 0.0001,
    buoyancy: 0.000178,
    drift: 7.2e-6,
    error: -0.1,
    uRepeatability: 0.07071067811865475,
    uc: 0.19701030725997562,
    veff: 241.0325947404267,
    k: 2.010428854013973,
    expanded: 0.3960752062536134,
  },
  {
    nominal: 50,
    mRef: 50.000006,
    indication: 50.0001,
    repeatability: [50.0001, 50.0001, 50.0001, 50.0001, 50.0002],
    standardExpanded: 4e-5,
    eccentricity: 0,
    buoyancy: 0.000445,
    drift: 1.8e-5,
    error: 0.094,
    uRepeatability: 0.044721359549995794,
    uc: 0.44990628653828196,
    veff: 40972.10211211111,
    k: 2.000063463197792,
    expanded: 0.8998411255682143,
  },
  {
    nominal: 100,
    mRef: 99.999988,
    indication: 99.9999,
    repeatability: [99.9999, 100, 99.9999, 100, 100],
    standardExpanded: 5.33e-5,
    eccentricity: 0.0001,
    buoyancy: 0.00089,
    drift: 3.6e-5,
    error: -0.088,
    uRepeatability: 0.05477225575051661,
    uc: 0.8956038275003835,
    veff: 285944.169545989,
    k: 2.0000111869354855,
    expanded: 1.791217674063006,
  },
  {
    nominal: 200,
    mRef: 200,
    indication: 200,
    repeatability: [200, 200, 199.9999, 200, 200],
    standardExpanded: 0.0001,
    eccentricity: 0,
    buoyancy: 0.00178,
    drift: 7.2e-5,
    error: 0.0,
    uRepeatability: 0.044721359549995794,
    uc: 1.7831855390470914,
    veff: 10110814.30216711,
    k: 2.0000026911604296,
    expanded: 3.5663758769325447,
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
    u: 0,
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

export const ENGINE_VERSION = "0.6.0";

export function fixed(value: number, digits: number): string {
  return value.toFixed(digits).replace(".", decimalSeparator());
}

export function localDecimal(text: string): string {
  return text.replace(",", decimalSeparator());
}
