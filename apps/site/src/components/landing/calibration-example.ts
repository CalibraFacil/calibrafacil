import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { decimalSeparator } from "@calibra-facil/shared/format";

export const COVERAGE_PROBABILITY = 0.9545;

export const REPEATABILITY_DOF = 4;

export const EXAMPLE_INPUTS = {
  standardCoverageFactor: 2,
  resolution: 0.0001,
  repeatabilityLoad: 200,
  repeatability: [200, 200, 199.9999, 199.9999, 199.9999],
  eccentricityLoad: 50,
  eccentricityCentre: 50,
  eccentricityPositions: [50.0002, 49.9999, 50.0003, 50.0001],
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
    standardExpanded: 2.67e-5,
    buoyancy: 8.9e-5,
    drift: 3.6e-6,
    error: 0.0012,
    uRepeatability: 0.05477225575051661,
    uc: 0.11436279625239437,
    veff: 76.02502023307439,
    k: 2.033434068496741,
    expanded: 0.2325492060681701,
  },
  {
    nominal: 20,
    mRef: 20,
    indication: 20,
    standardExpanded: 3.33e-5,
    buoyancy: 0.000178,
    drift: 7.2e-6,
    error: 0,
    uRepeatability: 0.05477225575051661,
    uc: 0.1946271542377031,
    veff: 637.7217252177855,
    k: 2.0039346616590414,
    expanded: 0.39002010047699365,
  },
  {
    nominal: 50,
    mRef: 50.000006,
    indication: 49.9999,
    standardExpanded: 4e-5,
    buoyancy: 0.000445,
    drift: 1.8e-5,
    error: -0.106,
    uRepeatability: 0.05477225575051661,
    uc: 0.45925552437253997,
    veff: 19771.291462452446,
    k: 2.0001288999640088,
    expanded: 0.9185702467656425,
  },
  {
    nominal: 100,
    mRef: 99.999988,
    indication: 100,
    standardExpanded: 5.33e-5,
    buoyancy: 0.00089,
    drift: 3.6e-5,
    error: 0.012,
    uRepeatability: 0.05477225575051661,
    uc: 0.9103696442471414,
    veff: 305273.11191896175,
    k: 2.00001063334962,
    expanded: 1.8207489687729934,
  },
  {
    nominal: 200,
    mRef: 200,
    indication: 199.9999,
    standardExpanded: 0.0001,
    buoyancy: 0.00178,
    drift: 7.2e-5,
    error: -0.1,
    uRepeatability: 0.05477225575051661,
    uc: 1.8167967818847262,
    veff: 4842201.85392022,
    k: 2.0000029601955145,
    expanded: 3.6335989418431365,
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
    u: 0.05477225575051661,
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
    u: 0.017320508075688773,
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
