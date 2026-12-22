// The comparison of an engine answer with the oracle's expected line, by the
// rules of rust/oracle/e2e_compare.py where the client can follow them:
//
// - a success with a success: the result member by member, every number as
//   text, digit for digit; the engine-only members (`diagnostics`, the two
//   fingerprints, `build`) are left out, as is the `message` of a failed step;
// - `secondOrder` (PROTOCOL 5: each figure written through a bound on its
//   error, which the response does not carry): each figure the engine wrote is
//   compared with the oracle's exact one (`exact30` of the side file; u₂² as
//   its `combinedVariance` plus its `varianceIncrement`) at the figure's own
//   written resolution: with q the power of ten of its last non-zero written
//   digit, |written − exact| ≤ q. A figure written `0` is accepted when the
//   exact one is below the refusal thresholds of SPEC 6 (the shift below
//   10⁻³·max(u_c, √|u₂²|), the ratio below 10⁻⁶·max(1, ratio)), and for the
//   variance and its root only when the exact one is zero. The engine's own
//   check reads the true bound; this one cannot, so it is weaker;
// - a missing `secondOrder` with `DIAG_SECOND_ORDER_UNAVAILABLE` (`precision`
//   or `overflow`) where the oracle makes the assessment is a refusal: a class
//   of its own, counted, not a difference;
// - an error with an error: the code, the path when the oracle gives one, and
//   every parameter;
// - anything else is a mismatch.

export interface Difference {
  readonly where: string;
  readonly kind: string;
  readonly engine: unknown;
  readonly oracle: unknown;
}

const ENGINE_ONLY = new Set(["diagnostics", "inputFingerprint", "resultFingerprint", "build"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface Exact {
  readonly negative: boolean;
  readonly coefficient: bigint;
  readonly exponent: number;
}

function exact(text: string): Exact | undefined {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (match === null) return undefined;
  const fraction = match[3] ?? "";
  return { negative: match[1] === "-", coefficient: BigInt(`${match[2] ?? ""}${fraction}`), exponent: Number(match[4] ?? "0") - fraction.length };
}

function signed(value: Exact, exponent: number): bigint {
  const magnitude = value.coefficient * 10n ** BigInt(value.exponent - exponent);
  return value.negative ? -magnitude : magnitude;
}

function absolute(value: bigint): bigint {
  return value < 0n ? -value : value;
}

/** The exponent of the last non-zero digit of a non-zero value. */
function lastDigit(value: Exact): number {
  let { coefficient, exponent } = value;
  while (coefficient !== 0n && coefficient % 10n === 0n) {
    coefficient /= 10n;
    exponent += 1;
  }
  return exponent;
}

function sum(a: Exact, b: Exact): Exact {
  const floor = Math.min(a.exponent, b.exponent);
  const total = signed(a, floor) + signed(b, floor);
  return { negative: total < 0n, coefficient: absolute(total), exponent: floor };
}

/** |a| < factor·|b| for factor 10^power, exactly. */
function below(a: Exact, b: Exact, power: number): boolean {
  const floor = Math.min(a.exponent, b.exponent + power);
  return absolute(signed(a, floor)) < absolute(signed({ ...b, exponent: b.exponent + power }, floor));
}

/** |a|² < factor·|b| for factor 10^power, exactly. */
function squareBelow(a: Exact, b: Exact, power: number): boolean {
  const square: Exact = { negative: false, coefficient: a.coefficient * a.coefficient, exponent: 2 * a.exponent };
  return below(square, b, power);
}

export interface SecondOrderContext {
  /** The oracle's exact figures (`exact30` of the side file). */
  readonly exact30?: Record<string, unknown>;
  /** The combined standard uncertainty of the result, for the threshold of a shift written `0`. */
  readonly combinedStandardUncertainty?: string;
  /** Figures accepted by the rule above, and of them the ones written `0`. */
  checked: number;
  zeros: number;
}

function truthOf(key: string, context: SecondOrderContext): Exact | undefined {
  const figures = context.exact30;
  if (figures === undefined) return undefined;
  if (key === "variance" && typeof figures.combinedVariance === "string" && typeof figures.varianceIncrement === "string") {
    const combined = exact(figures.combinedVariance);
    const increment = exact(figures.varianceIncrement);
    return combined === undefined || increment === undefined ? undefined : sum(combined, increment);
  }
  const value = figures[key];
  return typeof value === "string" ? exact(value) : undefined;
}

/** Whether a figure written `0` is consistent with the exact one (the refusal thresholds of SPEC 6). */
function zeroAccepted(key: string, truth: Exact, context: SecondOrderContext): boolean {
  if (truth.coefficient === 0n) return true;
  if (key === "estimateShift") {
    const uc = exact(context.combinedStandardUncertainty ?? "0");
    const variance = truthOf("variance", context);
    return (uc !== undefined && below(truth, uc, -3)) || (variance !== undefined && squareBelow(truth, variance, -6));
  }
  if (key === "relativeIncrease") {
    const one: Exact = { negative: false, coefficient: 1n, exponent: 0 };
    return below(truth, one, -6);
  }
  return false;
}

function compareSecondOrder(engine: Record<string, unknown>, oracle: Record<string, unknown>, out: Difference[], where: string, context: SecondOrderContext): void {
  for (const key of [...new Set([...Object.keys(engine), ...Object.keys(oracle)])].toSorted()) {
    const a = key in engine ? engine[key] : "<absent>";
    const written = key in oracle ? oracle[key] : "<absent>";
    if (a === null || written === null || a === "<absent>" || written === "<absent>") {
      if (a !== written) out.push({ where: `${where}.${key}`, kind: "secondOrder-null", engine: a, oracle: written });
      continue;
    }
    const truth = truthOf(key, context);
    const figure = typeof a === "string" ? exact(a) : undefined;
    if (truth === undefined || figure === undefined) {
      out.push({ where: `${where}.${key}`, kind: "secondOrder-no-reference", engine: a, oracle: written });
      continue;
    }
    if (figure.coefficient === 0n) {
      if (zeroAccepted(key, truth, context)) {
        context.checked += 1;
        context.zeros += 1;
        continue;
      }
    } else {
      const q = lastDigit(figure);
      const floor = Math.min(figure.exponent, truth.exponent, q);
      if (absolute(signed(figure, floor) - signed(truth, floor)) <= 10n ** BigInt(q - floor)) {
        context.checked += 1;
        continue;
      }
    }
    out.push({ where: `${where}.${key}`, kind: "secondOrder-resolution", engine: a, oracle: context.exact30?.[key] ?? written });
  }
}

/** A result, or one measurand's of a joint evaluation, which carries its own fingerprints since contract 1.4. */
function resultLevel(where: string): boolean {
  return where === "result" || /^result\.measurands\[\d+\]$/.test(where);
}

const CONVOLUTION_FIGURES = ["convolutionCoverageFactor", "distributionFactorCoverage"] as const;

/**
 * The differences of one case without the U-shaped convolution figures the engine left out because their own work
 * limit was spent (SPEC 5), and where that happened: a `dominantNonNormalContribution` of distribution `uShaped`
 * whose two figures are missing in the engine, every other parameter equal (as rust/oracle/e2e_compare.py counts it).
 */
export function convolutionWithheld(found: readonly Difference[], oracleResult: unknown): { readonly rest: Difference[]; readonly withheld: string[] } {
  const withheld: string[] = [];
  let rest = [...found];
  const owners = new Set(found.filter((difference) => difference.kind === "missing-in-engine" && CONVOLUTION_FIGURES.some((name) => difference.where.endsWith(`.dominantNonNormalContribution.${name}`))).map((difference) => difference.where.slice(0, difference.where.lastIndexOf("."))));
  for (const owner of owners) {
    const dominant = owner
      .split(/\.|\[|\]/)
      .filter((part) => part !== "" && part !== "result")
      .reduce<unknown>((value, part) => (Array.isArray(value) ? value[Number(part)] : isRecord(value) ? value[part] : undefined), oracleResult);
    const both = CONVOLUTION_FIGURES.every((name) => rest.some((difference) => difference.where === `${owner}.${name}` && difference.kind === "missing-in-engine"));
    const other = rest.some((difference) => difference.where.startsWith(`${owner}.`) && !CONVOLUTION_FIGURES.some((name) => difference.where === `${owner}.${name}`));
    if (isRecord(dominant) && dominant.distribution === "uShaped" && both && !other) {
      rest = rest.filter((difference) => !CONVOLUTION_FIGURES.some((name) => difference.where === `${owner}.${name}`));
      withheld.push(owner.replace(/\.dominantNonNormalContribution$/, ""));
    }
  }
  return { rest, withheld };
}

export function compareValues(engine: unknown, oracle: unknown, out: Difference[], where: string, context: SecondOrderContext = { checked: 0, zeros: 0 }): void {
  if (isRecord(oracle) && isRecord(engine)) {
    const keys = Object.keys(oracle);
    for (const key of Object.keys(engine)) {
      if (!(key in oracle) && !(resultLevel(where) && ENGINE_ONLY.has(key))) keys.push(key);
    }
    for (const key of keys) {
      const path = `${where}.${key}`;
      if (!(key in engine)) out.push({ where: path, kind: "missing-in-engine", engine: undefined, oracle: oracle[key] });
      else if (!(key in oracle)) out.push({ where: path, kind: "extra-in-engine", engine: engine[key], oracle: undefined });
      else {
        const a = engine[key];
        const b = oracle[key];
        if (key === "secondOrder" && isRecord(a) && isRecord(b)) compareSecondOrder(a, b, out, path, context);
        else compareValues(a, b, out, path, context);
      }
    }
    return;
  }
  if (Array.isArray(oracle) && Array.isArray(engine)) {
    if (oracle.length !== engine.length) {
      out.push({ where, kind: "length", engine: engine.length, oracle: oracle.length });
      return;
    }
    for (let index = 0; index < oracle.length; index += 1) compareValues(engine[index], oracle[index], out, `${where}[${index}]`, context);
    return;
  }
  if (engine !== oracle) out.push({ where, kind: "value", engine, oracle });
}

export interface ErrorShape {
  readonly code: string;
  readonly path: string;
  readonly params: unknown;
}

function sameParams(a: unknown, b: unknown): boolean {
  if (!isRecord(a) || !isRecord(b)) return a === b;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => key in b && JSON.stringify(a[key]) === JSON.stringify(b[key]));
}

export function compareError(engine: ErrorShape, oracle: Record<string, unknown>, out: Difference[]): void {
  if (engine.code !== oracle.code) {
    out.push({ where: "error.code", kind: "error-code", engine: engine.code, oracle: oracle.code });
    return;
  }
  if ("path" in oracle && engine.path !== oracle.path) out.push({ where: "error.path", kind: "error-path", engine: engine.path, oracle: oracle.path });
  if (!sameParams(engine.params, oracle.params ?? {})) out.push({ where: "error.params", kind: "error-params", engine: engine.params, oracle: oracle.params });
}

/**
 * The result as the comparison reads it: plain JSON, the `message` of each failed step left out, and the parameters
 * of `DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION` as the member `dominantNonNormalContribution`, which is where the oracle
 * writes what that diagnostic must carry (as rust/oracle/e2e_compare.py reads it).
 */
export function comparable(result: unknown): unknown {
  const copy: unknown = JSON.parse(JSON.stringify(result));
  if (isRecord(copy) && Array.isArray(copy.steps)) {
    for (const step of copy.steps) {
      if (isRecord(step) && isRecord(step.error)) delete step.error.message;
    }
  }
  const lift = (target: Record<string, unknown>): void => {
    if (!Array.isArray(target.diagnostics)) return;
    const dominant = target.diagnostics.find((diagnostic: unknown) => isRecord(diagnostic) && diagnostic.code === "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION");
    if (isRecord(dominant)) target.dominantNonNormalContribution = dominant.params;
  };
  if (isRecord(copy)) lift(copy);
  if (isRecord(copy) && Array.isArray(copy.measurands)) {
    for (const measurand of copy.measurands) {
      if (!isRecord(measurand)) continue;
      lift(measurand);
      delete measurand.diagnostics;
    }
  }
  return copy;
}

export interface Stability {
  readonly binary64Stable: boolean;
  readonly precisionRefusal: boolean;
  readonly exact30?: Record<string, unknown>;
}

/** The reason of the engine's `DIAG_SECOND_ORDER_UNAVAILABLE`, if it has one. */
export function secondOrderRefusal(diagnostics: readonly { code: string; params: unknown }[]): string | undefined {
  for (const diagnostic of diagnostics) {
    if (diagnostic.code === "DIAG_SECOND_ORDER_UNAVAILABLE" && isRecord(diagnostic.params) && typeof diagnostic.params.reason === "string") return diagnostic.params.reason;
  }
  return undefined;
}
