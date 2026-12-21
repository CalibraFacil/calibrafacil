import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { decimalSeparator } from "@calibra-facil/shared/format";

export const COVERAGE_PROBABILITY = 0.9545;

export const REPEATABILITY_DOF = 4;

export const EXAMPLE_INPUTS = {
  standardCoverageFactor: 2,
  resolution: 0.0001,
  repeatabilityLoad: 200,
  repeatability: [199.9999, 199.9998, 200, 199.9999, 199.9999],
  eccentricityLoad: 50,
  eccentricityCentre: 49.9999,
  eccentricityPositions: [49.9999, 49.9998, 50, 49.9998],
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
    indication: 9.9998,
    standardExpanded: 0.0000267,
    buoyancy: 0.000089,
    drift: 0.0000036,
    error: -0.1988,
    uRepeatability: 0.07071067811865475,
    uc: 0.1217053045954859,
    veff: 35.10411374632795,
    k: 2.0739991918786527,
    expanded: 0.252416703378383,
  },
  {
    nominal: 20,
    mRef: 20,
    indication: 19.9998,
    standardExpanded: 0.0000333,
    buoyancy: 0.000178,
    drift: 0.0000072,
    error: -0.2,
    uRepeatability: 0.07071067811865475,
    uc: 0.19701030387608326,
    veff: 241.03257818031173,
    k: 2.0104288540139876,
    expanded: 0.39607519945054154,
  },
  {
    nominal: 50,
    mRef: 50.000006,
    indication: 49.9999,
    standardExpanded: 0.00004,
    buoyancy: 0.000445,
    drift: 0.000018,
    error: -0.106,
    uRepeatability: 0.07071067811865475,
    uc: 0.45414644847963964,
    veff: 6806.183780161288,
    k: 2.000369834140165,
    expanded: 0.9084608558205617,
  },
  {
    nominal: 100,
    mRef: 99.999988,
    indication: 99.9998,
    standardExpanded: 0.0000533,
    buoyancy: 0.00089,
    drift: 0.000036,
    error: -0.188,
    uRepeatability: 0.07071067811865475,
    uc: 0.89671969375423,
    veff: 103453.88729926536,
    k: 2.000026609825637,
    expanded: 1.7934632490631561,
  },
  {
    nominal: 200,
    mRef: 200,
    indication: 199.9999,
    standardExpanded: 0.0001,
    buoyancy: 0.00178,
    drift: 0.000072,
    error: -0.1,
    uRepeatability: 0.07071067811865475,
    uc: 1.787759487925227,
    veff: 1634392.4559723383,
    k: 2.000003973526411,
    expanded: 3.5755260795599955,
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
    u: 0.02886751345948129,
  },
  {
    key: "dI_digL",
    source: msg`Arredondamento na carga`,
    symbol: ["δI", "digL"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.02886751345948129,
  },
  {
    key: "dI_ecc",
    source: msg`Excentricidade`,
    symbol: ["δI", "ecc"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.00577338722184242,
  },
  {
    key: "m_ref",
    source: msg`Padrões (certificado)`,
    symbol: ["δm", "c"],
    type: "B",
    distribution: "Normal",
    dof: Number.POSITIVE_INFINITY,
    u: 0.01335,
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
    distribution: null,
    dof: Number.POSITIVE_INFINITY,
    u: 0.0036,
  },
];

export const ENGINE_VERSION = "1.0.0";

export function fixed(value: number, digits: number): string {
  return value.toFixed(digits).replace(".", decimalSeparator());
}

export function localDecimal(text: string): string {
  return text.replace(",", decimalSeparator());
}
