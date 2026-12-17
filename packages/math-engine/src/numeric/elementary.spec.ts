/**
 * numeric/elementary.ts: exp, log, log1p and log10 on the four basic operations.
 *
 * Two things are held here. The double each function returns is pinned bit for
 * bit: the point of the module is that every runtime gives that double, and
 * these are the ones Node and Bun both give. And each is compared with a value
 * computed by mpmath at 60 significant digits
 * (`scripts/elementary-reference.py`), which does not use the engine.
 */

import { describe, expect, it } from "vitest";
import { exp, log, log1p, log10 } from "./elementary.js";

const WORDS = new DataView(new ArrayBuffer(8));

function bits(value: number): bigint {
  WORDS.setFloat64(0, value);
  return WORDS.getBigUint64(0);
}

function hex(value: number): string {
  return bits(value).toString(16).padStart(16, "0");
}

/** Doubles between two values of the same sign: 0 when they are the same double. */
function ulpsApart(a: number, b: number): number {
  const difference = bits(a) - bits(b);
  return Number(difference < 0n ? -difference : difference);
}

type Row = readonly [x: number, reference: number, pinned: string];

// [x, f(x) from mpmath at 20 significant digits, the double the engine returns]
const EXP: readonly Row[] = [
  [-745, 2.8223507304719370764e-324, "0000000000000001"],
  [-708.4, 2.2171190816642651031e-308, "000ff15b469edf89"],
  [-100.25, 2.8971980832101478072e-44, "36e4acd31e167ebb"],
  [-20, 2.061153622438557828e-9, "3e21b48655f37267"],
  [-1.5, 0.22313016014842982893, "3fcc8f87724b5c1d"],
  [-0.6931471805599453, 0.5000000000000000116, "3fe0000000000000"],
  [-0.35, 0.70468808971871345, "3fe68cce09671f71"],
  [-1e-5, 0.99999000004999983333, "3fefffeb07515653"],
  [1e-10, 1.0000000001, "3ff000000006df38"],
  [0.1, 1.1051709180756476309, "3ff1aec7b35a00d4"],
  [0.34657359027997264, 1.4142135623730950324, "3ff6a09e667f3bcc"],
  [0.5, 1.6487212707001281468, "3ffa61298e1e069c"],
  [1, 2.7182818284590452354, "4005bf0a8b145769"],
  [1.0397207708399179, 2.8284271247461898422, "4006a09e667f3bcc"],
  [2.5, 12.182493960703473438, "40285d6fd931e0bb"],
  [10, 22026.465794806716517, "40d5829dcf950560"],
  [37.5, 1.9321599304402836208e+16, "4351293919c201e5"],
  [100, 2.6881171418161354484e+43, "48f3494a9b171bf5"],
  [500.123, 1.587300572532893164e+217, "6d0705c1dda5a69c"],
  [709.78, 1.7928227943945156209e+308, "7fefe9ce5c4c52b4"],
];

const LOG: readonly Row[] = [
  [5e-324, -744.44007192138126231, "c0874385446d71c3"],
  [2.2250738585072014e-308, -708.39641853226410622, "c086232bdd7abcd2"],
  [1e-300, -690.77552789821370518, "c085963447f87fb5"],
  [1e-10, -23.025850929940456804, "c037069e2aa2aa5b"],
  [0.001, -6.9077552789821370312, "c01ba18a998fffa0"],
  [0.1, -2.3025850929940456285, "c0026bb1bbb55515"],
  [0.5, -0.69314718055994530942, "bfe62e42fefa39ef"],
  [0.7071067811865476, -0.34657359027997258635, "bfd62e42fefa39ee"],
  [0.9999999, -1.0000000494736474329e-7, "be7ad7f2b1049b9f"],
  [1.0000001, 9.9999995058387045178e-8, "3e7ad7f2847b6492"],
  [1.25, 0.22314355131420975577, "3fcc8ff7c79a9a22"],
  [1.4142135623730951, 0.34657359027997272307, "3fd62e42fefa39f0"],
  [2, 0.69314718055994530942, "3fe62e42fefa39ef"],
  [2.718281828459045, 0.99999999999999994682, "3ff0000000000000"],
  [3.14159, 1.1447290411851783439, "3ff250cf662abf9a"],
  [10, 2.302585092994045684, "40026bb1bbb55516"],
  [1000, 6.9077552789821370521, "401ba18a998fffa0"],
  [123456.789, 11.723646487185881016, "40277281cad8a844"],
  [1e100, 230.25850929940456842, "406cc845b54b54f2"],
  [1.7976931348623157e308, 709.78271289338399673, "40862e42fefa39ef"],
];

const LOG1P: readonly Row[] = [
  [-0.999999, -13.81551055793551844, "c02ba18a998fc064"],
  [-0.9, -2.3025850929940459061, "c0026bb1bbb55516"],
  [-0.5, -0.69314718055994530942, "bfe62e42fefa39ef"],
  [-0.2928932188134525, -0.34657359027997266486, "bfd62e42fefa39ef"],
  [-0.1, -0.1053605156578263074, "bfbaf8e8210a415e"],
  [-1e-5, -1.0000050000333336651e-5, "bee4f8bc681e6006"],
  [-1e-10, -1.0000000000500000364e-10, "bddb7cdfd9dda4e3"],
  [-1e-20, -9.9999999999999994516e-21, "bbc79ca10c924223"],
  [1e-20, 9.9999999999999994515e-21, "3bc79ca10c924223"],
  [1e-10, 9.9999999995000003644e-11, "3ddb7cdfd9d1d693"],
  [1e-5, 9.9999500003333316514e-6, "3ee4f8aea9ae7317"],
  [0.01, 0.0099503308531680830543, "3f8460d6ccca3677"],
  [0.1, 0.09531017980432486509, "3fb8663f793c46c7"],
  [0.41421356237309503, 0.34657359027997264456, "3fd62e42fefa39ef"],
  [0.5, 0.40546510810816438198, "3fd9f323ecbf984c"],
  [1, 0.69314718055994530942, "3fe62e42fefa39ef"],
  [3, 1.3862943611198906188, "3ff62e42fefa39ef"],
  [1e5, 11.512935464920228753, "4027069f7a2d94f6"],
  [1e16, 36.841361487904731044, "40426bb1bbb55516"],
  [1e300, 690.77552789821370526, "4085963447f87fb5"],
];

const LOG10: readonly Row[] = [
  [5e-324, -323.30621534311580366, "c07434e6420f4374"],
  [1e-300, -299.99999999999999999, "c072c00000000000"],
  [1e-10, -9.9999999999999999842, "c024000000000000"],
  [0.001, -2.999999999999999991, "c008000000000000"],
  [0.02, -1.6989700043360187957, "bffb2efb2bd82180"],
  [0.3, -0.52287874528033757878, "bfe0bb6c34d81502"],
  [0.5, -0.30102999566398119521, "bfd34413509f79ff"],
  [0.9, -0.045757490560675114695, "bfa76d869b02a02e"],
  [1.1, 0.041392685158225075817, "3fa5316c0a18add6"],
  [2, 0.30102999566398119521, "3fd34413509f79ff"],
  [3, 0.4771212547196624373, "3fde8927964fd5fd"],
  [7, 0.84509804001425683071, "3feb0b0b0b78cc3f"],
  [9.99, 0.99956548822598231796, "3feffc70c34481fc"],
  [20, 1.3010299956639811952, "3ff4d104d427de80"],
  [50, 1.6989700043360188048, "3ffb2efb2bd82180"],
  [1234.5, 3.0914910942679510818, "4008bb5faece0c80"],
  [65536, 4.8164799306236991234, "40134413509f79ff"],
  [1e15, 15.0, "402e000000000000"],
  [3e22, 22.477121254719662437, "40367a249e593f58"],
  [1.7976931348623157e308, 308.25471555991674385, "40734413509f79ff"],
];

describe("elementary functions: the same double on every runtime", () => {
  it.each(EXP)("exp(%d)", (x, reference, pinned) => {
    expect(hex(exp(x))).toBe(pinned);
    expect(ulpsApart(exp(x), reference)).toBeLessThanOrEqual(1);
  });

  it.each(LOG)("log(%d)", (x, reference, pinned) => {
    expect(hex(log(x))).toBe(pinned);
    expect(ulpsApart(log(x), reference)).toBeLessThanOrEqual(1);
  });

  it.each(LOG1P)("log1p(%d)", (x, reference, pinned) => {
    expect(hex(log1p(x))).toBe(pinned);
    expect(ulpsApart(log1p(x), reference)).toBeLessThanOrEqual(1);
  });

  it.each(LOG10)("log10(%d)", (x, reference, pinned) => {
    expect(hex(log10(x))).toBe(pinned);
    expect(ulpsApart(log10(x), reference)).toBeLessThanOrEqual(2);
  });

  it("a sweep of 50 000 arguments has the pinned digest (Node 26 and Bun 1.4 both give it)", () => {
    const mask = (1n << 64n) - 1n;
    let state = 0x243f6a8885a308d3n;
    const uniform = (): number => {
      state ^= (state << 13n) & mask;
      state ^= state >> 7n;
      state ^= (state << 17n) & mask;
      return Number(state >> 11n) / 2 ** 53;
    };
    let digest = 0n;
    for (let index = 0; index < 50000; index += 1) {
      const x = uniform() * 50;
      digest =
        (digest * 1000003n +
          bits(exp(x - 25)) +
          bits(log(x + 1e-9)) * 3n +
          bits(log1p(x - 0.99)) * 5n +
          bits(log10(x + 1e-9)) * 7n) &
        mask;
    }
    expect(digest.toString(16)).toBe("dbe92cac9d5f61c8");
  });
});

describe("elementary functions: limits and special values", () => {
  it("exp", () => {
    expect(exp(0)).toBe(1);
    expect(exp(-0)).toBe(1);
    expect(exp(1)).toBe(Math.E);
    expect(exp(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(exp(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(exp(Number.NaN)).toBeNaN();
    expect(exp(709.782712893384)).toBe(1.7976931348622732e308);
    expect(exp(709.7827128933841)).toBe(Number.POSITIVE_INFINITY);
    expect(exp(-745.1332191019411)).toBe(5e-324);
    expect(exp(-745.1332191019412)).toBe(0);
    expect(exp(1e-300)).toBe(1);
  });

  it("log", () => {
    expect(log(1)).toBe(0);
    expect(log(0)).toBe(Number.NEGATIVE_INFINITY);
    expect(log(-0)).toBe(Number.NEGATIVE_INFINITY);
    expect(log(-1)).toBeNaN();
    expect(log(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(log(Number.NaN)).toBeNaN();
    expect(log(Math.E)).toBe(1);
  });

  it("log1p", () => {
    expect(log1p(0)).toBe(0);
    expect(log1p(-1)).toBe(Number.NEGATIVE_INFINITY);
    expect(log1p(-1.5)).toBeNaN();
    expect(log1p(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
    expect(log1p(Number.NaN)).toBeNaN();
    expect(log1p(1e-300)).toBe(1e-300);
    expect(log1p(-1e-300)).toBe(-1e-300);
  });

  it("log10 is exact at every power of ten a double holds", () => {
    for (let power = -307; power <= 308; power += 1) {
      expect(log10(Number(`1e${power}`))).toBe(power);
    }
    expect(log10(0)).toBe(Number.NEGATIVE_INFINITY);
    expect(log10(-1)).toBeNaN();
    expect(log10(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
  });

  it("exp and log do not step backwards across their reduction boundaries", () => {
    for (const boundary of [0.34657359027997264, 1.0397207708399179, -0.34657359027997264, -1.0397207708399179]) {
      let previous = exp(boundary - 1e-13);
      for (let step = 1; step <= 2000; step += 1) {
        const value = exp(boundary - 1e-13 + step * 1e-16);
        expect(value).toBeGreaterThanOrEqual(previous);
        previous = value;
      }
    }
    for (const boundary of [Math.SQRT2, Math.SQRT1_2, 1]) {
      let previous = log(boundary - 1e-13);
      for (let step = 1; step <= 2000; step += 1) {
        const value = log(boundary - 1e-13 + step * 1e-16);
        expect(value).toBeGreaterThanOrEqual(previous);
        previous = value;
      }
    }
  });
});
