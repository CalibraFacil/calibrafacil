/**
 * statistics: the twelve statistics functions of gum/statistics.ts over grids and
 * random arguments, valid and not, including the places where the algorithm
 * changes regime (nu around 1e5, |t| around 40, p near 0, 0.5 and 1, x near 0
 * and 1, the series and the continued fraction of erf at 2).
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { ACCESSOR, FUNCTION, HOLE, INF, NAN, NEG_ZERO, NINF, SYMBOL, UNDEF, bigint, tagged, ulpsFrom, wireNumber } from "./common.js";

const BAD_SCALARS: readonly unknown[] = [
  "1", "", "abc", null, UNDEF, true, false, bigint("1"), SYMBOL, FUNCTION, NAN, INF, NINF, NEG_ZERO, [], [1], {}, { value: 1 }, tagged("Date"), tagged("Number"), tagged("String"), tagged("Map"), tagged("Object"),
];

function bad(rng: Rng): unknown {
  return rng.pick(BAD_SCALARS);
}

function logUniform(rng: Rng, lowExponent: number, highExponent: number): number {
  return 10 ** (lowExponent + rng.float() * (highExponent - lowExponent));
}

function sampleErfArgument(rng: Rng): unknown {
  const kind = rng.weighted([["grid", 25], ["uniform", 25], ["switch", 10], ["tiny", 8], ["large", 8], ["magnitude", 10], ["special", 8], ["tail", 6]] as const);
  switch (kind) {
    case "grid":
      return wireNumber(rng.int(-130, 130) / 20);
    case "uniform":
      return wireNumber(-8 + rng.float() * 16);
    case "switch":
      return wireNumber(ulpsFrom(2, rng.int(-6, 6)) * rng.pick([1, -1]));
    case "tiny":
      return wireNumber(rng.pick([1, -1]) * logUniform(rng, -320, -5));
    case "large":
      return wireNumber(rng.pick([1, -1]) * rng.pick([5.9, 6, 6.5, 8, 10, 26.5, 27, 38, 1e10, 1e100, 1e300, Number.MAX_VALUE]));
    case "magnitude":
      return wireNumber(rng.pick([1, -1]) * logUniform(rng, -3, 1.5));
    case "special":
      return rng.pick([0, NEG_ZERO, 1, -1, 0.5, 2, -2, 1.9999999999999998, 2.0000000000000004, Number.MIN_VALUE, NAN, INF, NINF]);
    default:
      return wireNumber(rng.pick([1, -1]) * (2 + rng.float() * 4));
  }
}

function sampleLogGammaArgument(rng: Rng): unknown {
  const kind = rng.weighted([["small", 20], ["mid", 25], ["large", 15], ["edge", 15], ["huge", 8], ["invalid", 10], ["grid", 15]] as const);
  switch (kind) {
    case "small":
      return wireNumber(logUniform(rng, -320, -0.3));
    case "mid":
      return wireNumber(0.5 + rng.float() * 9.5);
    case "large":
      return wireNumber(logUniform(rng, 1, 8));
    case "edge":
      return wireNumber(ulpsFrom(rng.pick([0.5, 10, 1, 2, 1.5, 100]), rng.int(-3, 3)));
    case "huge":
      return wireNumber(rng.pick([1e10, 1e15, 1e100, 1e300, 1.7e308, Number.MAX_VALUE, 2 ** 53, 1e22]));
    case "invalid":
      return rng.pick([0, -1, -0.5, NEG_ZERO, -1e300, NAN, INF, NINF, "1", UNDEF]);
    default:
      return wireNumber(rng.int(1, 400) / 8);
  }
}

function sampleProbability(rng: Rng, openInterval = true): unknown {
  const kind = rng.weighted([
    ["grid", 22],
    ["lowTail", 14],
    ["half", 10],
    ["highTail", 14],
    ["common", 12],
    ["boundary", 8],
    ["uniform", 12],
    ["invalid", openInterval ? 8 : 4],
  ] as const);
  switch (kind) {
    case "grid":
      return wireNumber(rng.int(1, 999) / 1000);
    case "lowTail":
      return wireNumber(logUniform(rng, -320, -1.2));
    case "half":
      return wireNumber(ulpsFrom(0.5, rng.int(-3, 3)));
    case "highTail":
      return wireNumber(1 - logUniform(rng, -16, -1.2));
    case "common":
      return wireNumber(rng.pick([0.5, 0.6827, 0.68, 0.9, 0.95, 0.9545, 0.99, 0.9973, 0.999, 0.99999, 0.025, 0.05, 0.975, 0.995, 0.1, 0.0005, 0.9995, 0.75, 0.25]));
    case "boundary":
      return wireNumber(rng.pick([0.02425, ulpsFrom(0.02425, 1), ulpsFrom(0.02425, -1), 1 - 0.02425, 1e-300, ulpsFrom(1e-300, 1), ulpsFrom(1e-300, -1), 1 - 2 ** -53, 1 - 2 ** -52, 5e-324, 1e-320, 2 ** -1022, 0.97575, 1 - 1e-300]));
    case "uniform":
      return wireNumber(rng.float());
    default:
      return rng.pick([0, 1, -0.5, 1.5, 2, NEG_ZERO, NAN, INF, NINF, "0.5", null, UNDEF, 1 + 2 ** -52, -1e-300]);
  }
}

function sampleDegrees(rng: Rng, allowBad = true): unknown {
  const kind = rng.weighted([["small", 22], ["grid", 20], ["series", 16], ["large", 12], ["infinite", 8], ["fractional", 12], ["tiny", 4], ["invalid", allowBad ? 6 : 0]] as const);
  switch (kind) {
    case "small":
      return wireNumber(rng.int(1, 12));
    case "grid":
      return wireNumber(rng.pick([1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 100, 1000, 1e4, 99999, 100000]));
    case "series":
      return wireNumber(rng.pick([99999, 100000, 100001, 100002, 1e5 + 0.5, 99999.5, 123456, 1e6, 1e7, 1e9, 1e12, 1e15, 1e100, 1e300, Number.MAX_VALUE]));
    case "large":
      return wireNumber(logUniform(rng, 2, 8));
    case "infinite":
      return INF;
    case "fractional":
      return wireNumber(logUniform(rng, -1.5, 2.5));
    case "tiny":
      return wireNumber(rng.pick([1e-300, 5e-324, 1e-10, 0.001, 0.01]));
    default:
      return rng.pick([0, -1, NEG_ZERO, NAN, NINF, "5", null, UNDEF, -0.5, true]);
  }
}

function sampleT(rng: Rng): unknown {
  const kind = rng.weighted([["small", 18], ["grid", 24], ["edge40", 14], ["large", 14], ["tiny", 6], ["special", 8], ["uniform", 16]] as const);
  const sign = rng.pick([1, -1]);
  switch (kind) {
    case "small":
      return wireNumber(sign * rng.float());
    case "grid":
      return wireNumber(rng.int(-120, 120) / 8);
    case "edge40":
      return wireNumber(sign * ulpsFrom(rng.pick([40, 39.9, 40.1, 12, 39, 41, 37.5]), rng.int(-2, 2)));
    case "large":
      return wireNumber(sign * rng.pick([1e3, 1e5, 1e10, 1e100, 1e154, 1.5e154, 1e200, 1e300, 1e308, Number.MAX_VALUE]));
    case "tiny":
      return wireNumber(sign * logUniform(rng, -320, -5));
    case "special":
      return rng.pick([0, NEG_ZERO, NAN, INF, NINF, 1, -1, 2.5, "1", null]);
    default:
      return wireNumber(sign * rng.float() * 30);
  }
}

function sampleBetaX(rng: Rng): unknown {
  const kind = rng.weighted([["uniform", 25], ["edges", 20], ["grid", 20], ["tiny", 10], ["special", 10], ["nearOne", 15]] as const);
  switch (kind) {
    case "uniform":
      return wireNumber(rng.float());
    case "edges":
      return wireNumber(rng.pick([0, 1, 5e-324, 1e-300, 1e-10, 0.5, 1 - 2 ** -53, 0.999999, 1e-6]));
    case "grid":
      return wireNumber(rng.int(0, 40) / 40);
    case "tiny":
      return wireNumber(logUniform(rng, -320, -3));
    case "nearOne":
      return wireNumber(1 - logUniform(rng, -16, -1));
    default:
      return rng.pick([-0.1, 1.1, NEG_ZERO, NAN, INF, NINF, "0.5", null, UNDEF, 2]);
  }
}

function sampleBetaShape(rng: Rng): unknown {
  const kind = rng.weighted([["log", 40], ["small", 20], ["half", 10], ["large", 12], ["edge", 6], ["invalid", 8], ["integer", 12]] as const);
  switch (kind) {
    case "log":
      return wireNumber(logUniform(rng, -2, 4));
    case "small":
      return wireNumber(rng.int(1, 40) / 10);
    case "half":
      return wireNumber(rng.pick([0.5, 1, 1.5, 2.5, 5, 10]));
    case "large":
      return wireNumber(logUniform(rng, 4, 6.5));
    case "edge":
      return wireNumber(rng.pick([1e-300, 5e-324, 1e10, 1e15, 49999.5, 50000, 1e300]));
    case "integer":
      return wireNumber(rng.int(1, 100));
    default:
      return rng.pick([0, -1, NEG_ZERO, NAN, INF, "1", null, UNDEF, -0.5]);
  }
}

function sampleValues(rng: Rng): number {
  const scale = 10 ** rng.int(-6, 6);
  const kind = rng.weighted([["normal", 50], ["integer", 15], ["equal", 8], ["wide", 7], ["tiny", 5], ["huge", 5], ["near", 10]] as const);
  switch (kind) {
    case "normal":
      return (rng.float() - 0.5) * 2 * scale + rng.pick([0, 1, 10, 100, -5]) * scale;
    case "integer":
      return rng.int(-1000, 1000);
    case "equal":
      return 3.5;
    case "wide":
      return rng.pick([1, -1]) * logUniform(rng, -20, 20);
    case "tiny":
      return rng.pick([1, -1]) * logUniform(rng, -320, -150);
    case "huge":
      return rng.pick([1, -1]) * logUniform(rng, 150, 308);
    default:
      return 1 + rng.int(-5, 5) * 2 ** -rng.int(30, 52);
  }
}

function numberArray(rng: Rng, options: { minLength?: number; maxLength?: number } = {}): unknown {
  const kind = rng.weighted([["valid", 78], ["short", 6], ["holes", 4], ["entries", 6], ["notArray", 6]] as const);
  const minLength = options.minLength ?? 0;
  const length = kind === "short" ? rng.int(0, Math.max(0, minLength - 1)) : rng.int(minLength, options.maxLength ?? 30);
  const equal = rng.chance(0.1);
  const first = sampleValues(rng);
  const values: unknown[] = Array.from({ length }, () => wireNumber(equal ? first : sampleValues(rng)));
  switch (kind) {
    case "holes":
      if (values.length > 0) values[rng.int(0, values.length - 1)] = rng.pick([HOLE, ACCESSOR]);
      return values;
    case "entries":
      if (values.length > 0) values[rng.int(0, values.length - 1)] = bad(rng);
      return values;
    case "notArray":
      return rng.pick(["1,2,3", 5, null, UNDEF, {}, { length: 3 }, tagged("Set"), true, NAN]);
    default:
      return values;
  }
}

function correlationMatrix(rng: Rng, size: number): number[][] {
  const kind = rng.weighted([["gram", 40], ["identity", 10], ["equi", 20], ["ones", 6], ["rounded", 14], ["chain", 10]] as const);
  const matrix = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => (i === j ? 1 : 0)));
  const set = (i: number, j: number, value: number): void => {
    (matrix[i] as number[])[j] = value;
    (matrix[j] as number[])[i] = value;
  };
  switch (kind) {
    case "identity":
      return matrix;
    case "equi": {
      const low = size > 1 ? -1 / (size - 1) : 0;
      const rho = low + rng.float() * (1 - low);
      const value = rng.chance(0.5) ? Math.round(rho * 100) / 100 : rho;
      for (let i = 0; i < size; i += 1) for (let j = i + 1; j < size; j += 1) set(i, j, value);
      return matrix;
    }
    case "ones":
      for (let i = 0; i < size; i += 1) for (let j = i + 1; j < size; j += 1) set(i, j, 1);
      return matrix;
    case "chain": {
      for (let i = 0; i + 1 < size; i += 1) set(i, i + 1, Math.round((rng.float() * 1.6 - 0.8) * 10) / 10);
      return matrix;
    }
    default: {
      const rank = rng.int(1, size + 1);
      const vectors = Array.from({ length: size }, () => Array.from({ length: rank }, () => rng.float() * 2 - 1));
      for (let i = 0; i < size; i += 1) {
        for (let j = i + 1; j < size; j += 1) {
          const dot = (a: number[], b: number[]): number => a.reduce((sum, value, index) => sum + value * (b[index] as number), 0);
          const vi = vectors[i] as number[];
          const vj = vectors[j] as number[];
          const value = dot(vi, vj) / Math.sqrt(dot(vi, vi) * dot(vj, vj));
          set(i, j, kind === "rounded" ? Math.round(value * 1e4) / 1e4 : value);
        }
      }
      return matrix;
    }
  }
}

function dofList(rng: Rng, size: number): unknown[] {
  return Array.from({ length: size }, () => {
    const kind = rng.weighted([["int", 35], ["infinite", 20], ["fractional", 20], ["large", 10], ["tiny", 4], ["small", 11]] as const);
    switch (kind) {
      case "int":
        return wireNumber(rng.int(1, 60));
      case "infinite":
        return INF;
      case "fractional":
        return wireNumber(rng.int(5, 400) / 10);
      case "large":
        return wireNumber(logUniform(rng, 3, 12));
      case "tiny":
        return wireNumber(rng.pick([1e-300, 1e-160, 1e-10, 5e-324]));
      default:
        return wireNumber(rng.pick([0.5, 1, 2, 3]));
    }
  });
}

function contributionList(rng: Rng, size: number): number[] {
  const magnitude = rng.pick([0, 0, 1, 1, 5, -50, 50, 150, -150, 200, -200, 300, -300]);
  return Array.from({ length: size }, () => (rng.chance(0.08) ? 0 : (0.1 + rng.float() * 10) * 10 ** (magnitude + rng.int(-2, 2))));
}

function welchRequest(rng: Rng) {
  const size = rng.int(1, 8);
  const contributions = contributionList(rng, size);
  const total = contributions.reduce((sum, value) => sum + value, 0);
  const kind = rng.weighted([["valid", 70], ["mismatch", 5], ["variance", 6], ["entries", 10], ["notArray", 5], ["scaled", 4]] as const);
  let variance: unknown = wireNumber(total);
  let contributionWire: unknown = contributions.map((value) => wireNumber(value));
  let dof: unknown = dofList(rng, size);
  switch (kind) {
    case "mismatch":
      dof = dofList(rng, size + rng.pick([-1, 1, 2]));
      break;
    case "variance":
      variance = rng.pick([wireNumber(-1), 0, NAN, INF, NEG_ZERO, "1", null, wireNumber(rng.float() * total), wireNumber(total * 3), wireNumber(1e-300), wireNumber(total * 1e-200)]);
      break;
    case "entries": {
      const list = contributionWire as unknown[];
      const dofs = dof as unknown[];
      if (rng.chance(0.5)) list[rng.int(0, size - 1)] = rng.pick([wireNumber(-1), NAN, INF, "1", null, HOLE, ACCESSOR, UNDEF]);
      else dofs[rng.int(0, size - 1)] = rng.pick([0, wireNumber(-2), NAN, NINF, "5", null, HOLE, ACCESSOR, UNDEF, NEG_ZERO]);
      break;
    }
    case "notArray":
      if (rng.chance(0.5)) contributionWire = rng.pick([5, "1", null, {}, UNDEF]);
      else dof = rng.pick([5, "1", null, {}, UNDEF]);
      break;
    case "scaled":
      variance = wireNumber(total * rng.pick([1e-300, 1e300, 1e-100, 1e100]));
      break;
    default:
  }
  return request("welchSatterthwaiteDegreesOfFreedom", [variance, contributionWire, dof]);
}

function generalizedRequest(rng: Rng) {
  const size = rng.int(1, 6);
  const kind = rng.weighted([["valid", 62], ["nonPsd", 8], ["asymmetric", 4], ["range", 4], ["diagonal", 3], ["shape", 6], ["entries", 6], ["variance", 4], ["dofs", 3]] as const);
  const scaled = Array.from({ length: size }, () => (rng.chance(0.1) ? 0 : (rng.float() * 2 - 1) * 10 ** rng.int(-8, 8)));
  let matrix: unknown[][] = correlationMatrix(rng, size).map((row) => row.map((value) => wireNumber(value)));
  let dofs: unknown = dofList(rng, size);
  const sumSquares = scaled.reduce((sum, value) => sum + value * value, 0);
  let variance: unknown = wireNumber(sumSquares * (0.5 + rng.float()));
  let scaledWire: unknown = scaled.map((value) => wireNumber(value));
  switch (kind) {
    case "nonPsd": {
      const n = Math.max(3, size);
      const value = -(0.5 + rng.float() * 0.5);
      matrix = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => wireNumber(i === j ? 1 : value)));
      scaledWire = Array.from({ length: n }, () => wireNumber(rng.float() + 0.1));
      dofs = dofList(rng, n);
      variance = wireNumber(1);
      break;
    }
    case "asymmetric":
      if (size > 1) matrix[0] = (matrix[0] as unknown[]).map((value, index) => (index === 1 ? wireNumber(0.3) : value));
      break;
    case "range":
      matrix = matrix.map((row, i) => row.map((value, j) => (i !== j && i === 0 ? wireNumber(1.5) : value)));
      break;
    case "diagonal":
      (matrix[0] as unknown[])[0] = wireNumber(rng.pick([0.5, 1.0000001, 2]));
      break;
    case "shape":
      matrix = rng.pick([matrix.slice(0, -1), matrix.map((row) => row.slice(0, -1)), [], matrix.concat([matrix[0] as unknown[]])]);
      break;
    case "entries":
      (matrix[rng.int(0, size - 1)] as unknown[])[rng.int(0, size - 1)] = rng.pick([NAN, "0.1", null, HOLE, ACCESSOR, UNDEF, INF]);
      break;
    case "variance":
      variance = rng.pick([wireNumber(-1), 0, NAN, INF, "1", null, wireNumber(1e-300), wireNumber(sumSquares * 1e300), wireNumber(sumSquares * 1e-300)]);
      break;
    case "dofs":
      if (rng.chance(0.5)) dofs = dofList(rng, size + rng.pick([-1, 1]));
      else (dofs as unknown[])[rng.int(0, size - 1)] = rng.pick([0, wireNumber(-1), NAN, NINF, "3"]);
      break;
    default:
  }
  if (kind === "valid" && rng.chance(0.08)) matrix = rng.pick([[], [[1]], "x", null, 5]) as unknown[][];
  return request("generalizedWelchSatterthwaiteDegreesOfFreedom", [variance, scaledWire, matrix, dofs]);
}

function defectMatrix(rng: Rng): unknown[][] {
  const size = rng.int(1, 7);
  const kind = rng.weighted([["gram", 25], ["rounded", 15], ["singular", 14], ["random", 18], ["equi", 12], ["residual", 8], ["asymmetric", 4], ["odd", 4]] as const);
  let matrix: number[][];
  switch (kind) {
    case "random": {
      matrix = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
      for (let i = 0; i < size; i += 1) for (let j = 0; j <= i; j += 1) {
        const value = i === j ? 1 : Math.round((rng.float() * 2 - 1) * 100) / 100;
        (matrix[i] as number[])[j] = value;
        (matrix[j] as number[])[i] = value;
      }
      break;
    }
    case "equi": {
      const rho = rng.pick([-0.9, -0.5, -0.34, -1 / Math.max(1, size - 1), -1 / Math.max(1, size - 1) - 1e-9, 0.99, 1, 0.5]);
      matrix = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => (i === j ? 1 : rho)));
      break;
    }
    case "singular": {
      matrix = correlationMatrix(rng, size);
      if (size > 1) {
        const row = (matrix[0] as number[]).slice();
        matrix[size - 1] = row.map((value, index) => (index === size - 1 ? 1 : value));
        for (let i = 0; i < size; i += 1) (matrix[i] as number[])[size - 1] = (matrix[size - 1] as number[])[i] as number;
        (matrix[size - 1] as number[])[size - 1] = 1;
        (matrix[0] as number[])[size - 1] = 1;
        (matrix[size - 1] as number[])[0] = 1;
      }
      break;
    }
    case "residual":
      matrix = [[1, 1, 0.5], [1, 1, rng.pick([0.5, 0.6, 0.5000001, 0.4999999999999])], [0.5, rng.pick([0.5, 0.6]), 1]];
      break;
    case "asymmetric":
      matrix = correlationMatrix(rng, Math.max(2, size));
      (matrix[0] as number[])[1] = 0.9;
      break;
    case "odd":
      matrix = [rng.pick([[2, 0], [0, 0], [1, 0], [0, 1]]).slice(), [0.3, rng.pick([1, 0, 4])]];
      break;
    default:
      matrix = correlationMatrix(rng, size);
      if (kind === "rounded") matrix = matrix.map((row) => row.map((value) => Math.round(value * 1000) / 1000));
  }
  return matrix.map((row) => row.map((value) => wireNumber(value)));
}

function fewer(rng: Rng, req: ReturnType<typeof request>) {
  if (rng.chance(0.03) && req.args.length > 0) return { ...req, args: req.args.slice(0, -1) };
  if (rng.chance(0.01)) return { ...req, args: [...req.args, 1] };
  return req;
}

export const statisticsArea: Area = {
  name: "statistics",
  run(context: AreaContext): void {
    const rng = context.rng;
    const heavy = { maxBytes: 20000 };
    context.fill("erf", context.n(250), () => fewer(rng, request("erf", [sampleErfArgument(rng)])), heavy);
    context.fill("log-gamma", context.n(220), () => fewer(rng, request("logGamma", [sampleLogGammaArgument(rng)])), heavy);
    context.fill("normal-quantile", context.n(250), () => fewer(rng, request("normalQuantile", [sampleProbability(rng)])), heavy);
    context.fill(
      "incomplete-beta",
      context.n(400),
      () => {
        if (rng.chance(0.25)) {
          const nu = rng.pick([1, 2, 3, 5, 10, 30, 100, 1e3, 1e4, 99999, 1e5]);
          const t = rng.float() * 20;
          return request("regularizedIncompleteBeta", [wireNumber(nu / (nu + t * t)), wireNumber(nu / 2), 0.5]);
        }
        return fewer(rng, request("regularizedIncompleteBeta", [sampleBetaX(rng), sampleBetaShape(rng), sampleBetaShape(rng)]));
      },
      heavy,
    );
    context.fill(
      "student-t-cdf",
      context.n(400),
      () => fewer(rng, request("studentTCdf", [sampleT(rng), sampleDegrees(rng)])),
      heavy,
    );
    context.fill(
      "student-t-quantile",
      context.n(400),
      () => fewer(rng, request("studentTQuantile", [sampleProbability(rng), sampleDegrees(rng)])),
      heavy,
    );
    context.fill(
      "coverage-factor",
      context.n(300),
      () => fewer(rng, request("coverageFactorForProbability", [sampleProbability(rng), sampleDegrees(rng)])),
      heavy,
    );
    context.fill("welch", context.n(250), () => welchRequest(rng), heavy);
    context.fill("generalized-welch", context.n(250), () => generalizedRequest(rng), heavy);
    context.fill(
      "correlation-matrix-defect",
      context.n(260),
      () => request("internal.correlationMatrixDefect", [defectMatrix(rng), rng.chance(0.5) ? wireNumber(1e-12) : rng.pick([0, 1e-15, 1e-9, 1e-6, 1e-3, 0.1, wireNumber(-1e-12), wireNumber(-0.5), NAN, INF, 1, 1e-12])]),
      heavy,
    );
    context.fill("mean", context.n(80), () => request("mean", [numberArray(rng, { minLength: 1 })]), heavy);
    context.fill("standard-deviation", context.n(80), () => request("sampleStandardDeviation", [numberArray(rng, { minLength: 2 })]), heavy);
    context.fill("uncertainty-of-mean", context.n(80), () => request("standardUncertaintyOfMean", [numberArray(rng, { minLength: 2 })]), heavy);
  },
};
