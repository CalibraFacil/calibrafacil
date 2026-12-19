// toDecimalText, canonicalDecimalText and the number grammar, against fixed
// cases and against the engine itself: for thousands of strings, the client's
// verdict (accepted, or refused with a reason and limit) is the one the engine
// gives the same text as a value of `formula.evaluate`, and the canonical text
// is the one the engine writes for the value.

import assert from "node:assert/strict";
import { test } from "node:test";

import { canonicalDecimalText, decimalTextFault, isCanonicalDecimalText, MathEngineError, toDecimalText } from "../src/index.ts";
import { testEngine } from "./support/engine.ts";

function refusal(run: () => unknown): { code: string; path: string; params: unknown } {
  try {
    run();
  } catch (error) {
    if (error instanceof MathEngineError) return { code: error.code, path: error.path, params: error.params };
    throw error;
  }
  throw new Error("not refused");
}

test("a finite number is its shortest round-trip text", () => {
  assert.equal(toDecimalText(0.1), "0.1");
  assert.equal(toDecimalText(1e21), "1e+21");
  assert.equal(toDecimalText(1.5e-7), "1.5e-7");
  assert.equal(toDecimalText(-0), "0");
  assert.equal(toDecimalText(Number.MAX_VALUE), "1.7976931348623157e+308");
  assert.equal(toDecimalText(5e-324), "5e-324");
  assert.equal(toDecimalText(0.1 + 0.2), "0.30000000000000004");
});

test("a bigint is its digits; text is itself when the engine accepts it", () => {
  assert.equal(toDecimalText(-12345678901234567890123456789n), "-12345678901234567890123456789");
  for (const text of ["0", "-0", "0.50", "1E+40", "1.5e-7", "9.99e4931", "1e-4932", "123.456e-10"]) assert.equal(toDecimalText(text), text);
});

test("what is not a number the engine accepts is refused before any call, with the engine's reason", () => {
  assert.deepEqual(refusal(() => toDecimalText(Number.NaN, "input.x")), { code: "CLIENT_NOT_FINITE", path: "input.x", params: { value: "NaN" } });
  assert.deepEqual(refusal(() => toDecimalText(Number.POSITIVE_INFINITY)), { code: "CLIENT_NOT_FINITE", path: "", params: { value: "Infinity" } });
  assert.deepEqual(refusal(() => toDecimalText(Number.NEGATIVE_INFINITY)), { code: "CLIENT_NOT_FINITE", path: "", params: { value: "-Infinity" } });
  for (const text of ["+5", ".5", "5.", "01", "NaN", "Infinity", "1,5", " 1", "1 ", "", "-", "1e", "1e+", "0x10", "١"]) {
    assert.deepEqual(refusal(() => toDecimalText(text)), { code: "CLIENT_INVALID_DECIMAL", path: "", params: { reason: "syntax" } }, text);
  }
  assert.deepEqual(refusal(() => toDecimalText("1".repeat(513))), { code: "CLIENT_INVALID_DECIMAL", path: "", params: { reason: "too_long", maximum: "512" } });
  assert.deepEqual(refusal(() => toDecimalText("1e4932")), { code: "CLIENT_INVALID_DECIMAL", path: "", params: { reason: "exponent", maximum: "4931" } });
  assert.deepEqual(refusal(() => toDecimalText("1.5e-4932")), { code: "CLIENT_INVALID_DECIMAL", path: "", params: { reason: "exponent", minimum: "-4932" } });
  assert.deepEqual(refusal(() => toDecimalText(10n ** 600n)), { code: "CLIENT_INVALID_DECIMAL", path: "", params: { reason: "too_long", maximum: "512" } });
  const notANumber: unknown = { valueOf: () => 1 };
  assert.deepEqual(
    refusal(() => (typeof notANumber === "object" ? toDecimalText(String(notANumber)) : undefined)),
    { code: "CLIENT_INVALID_DECIMAL", path: "", params: { reason: "syntax" } },
  );
});

test("the canonical text follows SPEC 2.3", () => {
  const cases: [string, string][] = [
    ["0.50", "0.5"],
    ["5e-1", "0.5"],
    ["1e2", "100"],
    ["100.0", "100"],
    ["20", "20"],
    ["0.0000001", "1E-7"],
    ["0.000001", "0.000001"],
    ["1e40", "1E+40"],
    ["1.5e-7", "1.5E-7"],
    ["-0", "0"],
    ["-12.50", "-12.5"],
    ["1234567890123456789012345678901234", "1234567890123456789012345678901234"],
    ["12345678901234567890123456789012345", "12345678901234567890123456789012345"],
    ["123456789012345678901234567890123450", "1.2345678901234567890123456789012345E+35"],
    ["1e33", "1000000000000000000000000000000000"],
    ["1e34", "1E+34"],
    ["123.456", "123.456"],
  ];
  for (const [text, canonical] of cases) {
    assert.equal(canonicalDecimalText(text), canonical, text);
    assert.ok(isCanonicalDecimalText(canonical), canonical);
  }
  assert.equal(canonicalDecimalText("abc"), undefined);
  assert.ok(!isCanonicalDecimalText("0.50"));
});

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function candidates(): string[] {
  const next = random(20261218);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] ?? items[0] ?? assert.fail("empty");
  const digits = (count: number): string => Array.from({ length: count }, () => String(Math.floor(next() * 10))).join("");
  const out: string[] = [];
  for (let index = 0; index < 4000; index += 1) {
    const sign = pick(["", "", "-", "+"]);
    const whole = pick(["0", digits(1 + Math.floor(next() * 4)), digits(1 + Math.floor(next() * 40)), "00", ""]);
    const fraction = pick(["", "", `.${digits(1 + Math.floor(next() * 30))}`, ".", `.${"0".repeat(Math.floor(next() * 600))}1`]);
    const exponent = pick(["", "", `e${Math.floor(next() * 9000) - 4500}`, `E+${Math.floor(next() * 5000)}`, `e-${4900 + Math.floor(next() * 60)}`, `e${4925 + Math.floor(next() * 10)}`, "e", "e+"]);
    out.push(`${sign}${whole}${fraction}${exponent}`);
  }
  out.push("1e4931", "9.99e4931", "1e4932", "1e-4932", "1.5e-4932", `7.${"7".repeat(500)}e-4432`, `7.${"7".repeat(500)}e-4433`, "0e99999", "0.000e-99999", "1".repeat(512), "1".repeat(513));
  return out;
}

test("the client's verdict on a string is the engine's, and its canonical text is the engine's", async () => {
  const engine = await testEngine();
  const texts = candidates();
  const outcomes = engine.batch(texts.map((text) => ({ op: "formula.evaluate", input: { formula: "x", values: { x: text } } }) as const));
  let accepted = 0;
  for (const [index, text] of texts.entries()) {
    const outcome = outcomes[index];
    assert.ok(outcome !== undefined);
    const fault = decimalTextFault(text);
    if (outcome.ok) {
      accepted += 1;
      assert.equal(fault, undefined, `${text}: the engine accepts it, the client does not`);
      const canonical = canonicalDecimalText(text) ?? "";
      if (canonical.replace(/^-/, "").replace(/E.*$/, "").replace(".", "").replace(/^0+/, "").length <= 34) assert.equal(outcome.result.value, canonical, `${text}: canonical text`);
    } else if (outcome.error.code === "ERR_RESULT_RANGE") {
      assert.equal(fault, undefined, `${text}: the engine reads it, the client does not`);
    } else {
      assert.equal(outcome.error.code, "ERR_INVALID_NUMBER", `${text.slice(0, 60)}: ${outcome.error.code}`);
      assert.deepEqual(fault, outcome.error.params, `${text.slice(0, 60)}`);
    }
  }
  assert.ok(accepted > 500, `${accepted} accepted`);
});
