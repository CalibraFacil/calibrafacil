import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { decimalSeparator } from "@calibra-facil/shared/format";

/*
 * The one calibration every picture on the page shows: CAL-2026-0093, the
 * Marte AUY220 analytical balance (220 g, d = 0,1 mg) of Laticínios Coxilha
 * Branca in the demo laboratory, calibrated with the platform's
 * weighing-instrument template (packages/method-templates,
 * templates/weighing-instrument.ts: EURAMET cg-18, E = I − m_ref). The
 * screenshots in public/shots are that record in the lab app and the portal,
 * and the certificate crops are its issued PDF.
 *
 * The values are not typed from the screen. The inputs are the record's
 * own (its "Leituras brutas", at full precision), and the outputs are what
 * the template computes from them on the math engine, which equal the
 * results stored on the record digit for digit. app.test.tsx compiles the
 * template from the catalog, runs it on these inputs with
 * executeCompiledMethod and compares every point's E, u_c, ν_eff, k and U and
 * the 10 g budget's components with the values below. A hand edit, or a
 * change to the template or the engine that moves a number, fails that test.
 *
 * Inputs in g, as the template reads them; results in mg.
 */

/** The coverage probability every point's k is computed for. */
export const COVERAGE_PROBABILITY = 0.9545;

/** Degrees of freedom of the repeatability term: five readings, ν = n − 1. */
export const REPEATABILITY_DOF = 4;

/**
 * Inputs every point shares, g: E2 weights whose certificate states k = 2,
 * d = 0,1 mg, and the eccentricity test's load, 50 g.
 */
export const EXAMPLE_INPUTS = {
  standardCoverageFactor: 2,
  resolution: 0.0001,
  eccentricityLoad: 50,
} as const;

export type ExamplePoint = {
  /** Nominal load, g. */
  nominal: number;
  /** Conventional mass of the standards, g. */
  mRef: number;
  /** Error-test indication I, g. */
  indication: number;
  /** The five repeatability readings, g. */
  repeatability: readonly [number, number, number, number, number];
  /** Expanded uncertainty U of the standards, from their certificate, g. */
  standardExpanded: number;
  /** Largest difference in the eccentricity test, |ΔI_ecc|max, g. */
  eccentricity: number;
  /** Air buoyancy u(δm_B), entered as a standard uncertainty, g. */
  buoyancy: number;
  /** Drift of the standards u(δm_D), entered as a standard uncertainty, g. */
  drift: number;
  /** E = I − m_ref. */
  error: number;
  /** Repeatability standard uncertainty (Type A, s). */
  uRepeatability: number;
  /** Combined standard uncertainty. */
  uc: number;
  /** Effective degrees of freedom. */
  veff: number;
  /** Coverage factor: the Student t quantile at ⌊ν_eff⌋ (GUM G.4.1). */
  k: number;
  /** Expanded uncertainty U = k·u_c. */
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

/**
 * The point the budget shows: 10 g, where no single component dominates
 * (from 50 g up, the air buoyancy entered for the weights is nearly all of
 * u_c) and ν_eff = 138 gives k = 2,02 rather than 2.
 */
export const BUDGET_POINT = POINTS[0];

export type BudgetComponent = {
  /** The template's formula output key for this component. */
  key: string;
  /** The uncertainty source, translated where it is shown. */
  source: MessageDescriptor;
  /** The GUM input quantity, base and subscript (δI_rep → ["δI", "rep"]). */
  symbol: readonly [string, string];
  type: "A" | "B";
  /**
   * The distribution the template's formula assumes for this input (its
   * divisor): rectangular for d/(2√3) and the eccentricity term, normal for
   * U/k from the weights' certificate and for s. null where the template takes
   * the standard uncertainty as entered (u_empuxo, u_deriva): the lab works it
   * out by cg-18 §7.1.2.2 / §7.1.2.3 and the model assigns no distribution.
   */
  distribution: "Normal" | "Retangular" | null;
  /** Degrees of freedom; Infinity for a Type B estimate. */
  dof: number;
  /** Standard uncertainty. */
  u: number;
};

/**
 * The 10 g point's components, in the order the template's u_combinada
 * formula adds them (cg-18 §7.1.1 for the indication, §7.1.2 for the
 * reference mass). The eccentricity term is zero: the test found no
 * difference at this point.
 */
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

/** A component's share of u_c², in percent: u²/u_c² · 100. */
export function share(component: BudgetComponent, uc: number): number {
  return ((component.u * component.u) / (uc * uc)) * 100;
}

/** The math engine version the run used (packages/math-engine ENGINE_VERSION). */
export const ENGINE_VERSION = "0.6.0";

/**
 * A number with a fixed number of decimals and the page's decimal separator
 * (@calibra-facil/shared/format): 0.2319 → "0,23" in pt-BR, "0.23" in
 * English. The values here never reach a thousands separator.
 */
export function fixed(value: number, digits: number): string {
  return value.toFixed(digits).replace(".", decimalSeparator());
}

/**
 * A number the code keeps as pt-BR text (a dossier's "3,307") in the page's
 * decimal separator.
 */
export function localDecimal(text: string): string {
  return text.replace(",", decimalSeparator());
}
