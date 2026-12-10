/*
 * The one calibration every product illustration on the page shows: a
 * 220 g / 0,1 mg analytical balance calibrated with the platform's
 * weighing-instrument template (packages/method-templates,
 * templates/weighing-instrument.ts: EURAMET cg-18, E = I − m_ref).
 *
 * The values are not drawn by hand. Every input the template takes is here
 * (POINTS and EXAMPLE_INPUTS, in grams, as the template reads them), and the
 * outputs are the template's own results on the math engine, copied at full
 * precision; the mocks only round them for display. app.test.tsx compiles the
 * template from the catalog, runs it on these inputs with
 * executeCompiledMethod, and compares every point's E, u_c, ν_eff, k and U,
 * the 200 g budget's components, the engine version and the input
 * fingerprint with the values below. A hand edit, or a change to the
 * template or the engine that moves a number, fails that test.
 *
 * Results in mg unless the name says otherwise.
 */

/** The coverage probability every point's k is computed for. */
export const COVERAGE_PROBABILITY = 0.9545;

/** Degrees of freedom of the repeatability term: five readings, ν = n − 1. */
export const REPEATABILITY_DOF = 4;

/**
 * Inputs every point shares, g: E2 weights whose certificate states k = 2,
 * d = 0,1 mg, and the eccentricity test (largest difference 0,1 mg at 100 g).
 */
export const EXAMPLE_INPUTS = {
  standardCoverageFactor: 2,
  resolution: 0.0001,
  eccentricityMaxDifference: 0.0001,
  eccentricityLoad: 100,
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
    nominal: 50,
    mRef: 50.00002,
    indication: 50.0001,
    repeatability: [50.0001, 50.0001, 50.0002, 50.0001, 50.0001],
    standardExpanded: 0.00003,
    buoyancy: 0.00001,
    drift: 0.000009,
    error: 0.08,
    uRepeatability: 0.044721359549995794,
    uc: 0.06542935758002034,
    veff: 18.32696813500783,
    k: 2.148852323637393,
    expanded: 0.1405980270699286,
  },
  {
    nominal: 100,
    mRef: 99.99997,
    indication: 100.0002,
    repeatability: [100.0001, 100.0002, 100.0001, 100.0002, 100.0002],
    standardExpanded: 0.00005,
    buoyancy: 0.00002,
    drift: 0.000015,
    error: 0.23,
    uRepeatability: 0.05477225575051661,
    uc: 0.08215840391181335,
    veff: 20.25002000002494,
    k: 2.1330283618908914,
    expanded: 0.17524620571158542,
  },
  {
    nominal: 200,
    mRef: 200.00004,
    indication: 200.0003,
    repeatability: [200.0002, 200.0003, 200.0003, 200.0002, 200.0003],
    standardExpanded: 0.0001,
    buoyancy: 0.00004,
    drift: 0.00003,
    error: 0.26,
    uRepeatability: 0.05477225575051661,
    uc: 0.11401758636283923,
    veff: 75.11122666679779,
    k: 2.033887166749484,
    expanded: 0.23189890568712968,
  },
];

/** The point the budget and the highlighted row show. */
export const BUDGET_POINT = POINTS[2];

export type BudgetComponent = {
  /** The template's formula output key for this component. */
  key: string;
  source: string;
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
 * The 200 g point's components, in the order the template's u_combinada
 * formula adds them (cg-18 §7.1.1 for the indication, §7.1.2 for the
 * reference mass).
 */
export const BUDGET: readonly BudgetComponent[] = [
  {
    key: "u_repetibilidade",
    source: "Repetibilidade",
    symbol: ["δI", "rep"],
    type: "A",
    distribution: "Normal",
    dof: REPEATABILITY_DOF,
    u: 0.05477225575051661,
  },
  {
    key: "u_res_zero",
    source: "Arredondamento no zero",
    symbol: ["δI", "dig0"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.02886751345948129,
  },
  {
    key: "u_res_carga",
    source: "Arredondamento na carga",
    symbol: ["δI", "digL"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.02886751345948129,
  },
  {
    key: "u_excentricidade",
    source: "Excentricidade",
    symbol: ["δI", "ecc"],
    type: "B",
    distribution: "Retangular",
    dof: Number.POSITIVE_INFINITY,
    u: 0.05773511352150296,
  },
  {
    key: "u_referencia",
    source: "Padrões (certificado)",
    symbol: ["δm", "c"],
    type: "B",
    distribution: "Normal",
    dof: Number.POSITIVE_INFINITY,
    u: 0.05,
  },
  {
    key: "u_empuxo",
    source: "Empuxo do ar",
    symbol: ["δm", "B"],
    type: "B",
    distribution: null,
    dof: Number.POSITIVE_INFINITY,
    u: 0.04,
  },
  {
    key: "u_deriva",
    source: "Deriva dos padrões",
    symbol: ["δm", "D"],
    type: "B",
    distribution: null,
    dof: Number.POSITIVE_INFINITY,
    u: 0.03,
  },
];

/** A component's share of u_c², in percent: u²/u_c² · 100. */
export function share(component: BudgetComponent, uc: number): number {
  return ((component.u * component.u) / (uc * uc)) * 100;
}

/**
 * The SHA-256 of the execution inputs the engine recorded for this run: the
 * hex part of CompiledMethodExecutionResult.inputFingerprint, which reads
 * "execution-input:<hex>".
 */
export const INPUT_FINGERPRINT =
  "c77abf7140b9c23a4a5805c64b179840e8e09609cce53efbc3bb46195493620e";

/** The math engine version the run used (packages/math-engine ENGINE_VERSION). */
export const ENGINE_VERSION = "0.6.0";

/**
 * A number with a fixed number of decimals and the pt-BR decimal comma:
 * 0.2319 → "0,23". The values here never reach a thousands separator.
 */
export function fixed(value: number, digits: number): string {
  return value.toFixed(digits).replace(".", ",");
}

/** A signed value: 0.26 → "+0,26". */
export function signed(value: number, digits: number): string {
  return `${value >= 0 ? "+" : "−"}${fixed(Math.abs(value), digits)}`;
}

/** A gram value with the last three decimals set apart: 200.0003 → "200,000 3". */
export function grams(value: number): string {
  const [whole, fraction = ""] = fixed(value, 4).split(",");
  return `${whole},${fraction.slice(0, 3)} ${fraction.slice(3)}`;
}
