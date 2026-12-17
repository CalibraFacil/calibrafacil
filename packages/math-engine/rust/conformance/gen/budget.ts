/**
 * budget: calculations of growing size, around the point where the reference
 * refuses them for the arithmetic work they need (2^19 units, charged as every
 * exact value is built). The accept/refuse boundary of a family pins the count
 * of constructions and their cost: one size apart, one of them is accepted and
 * the next is not.
 *
 * Each family names a hint (the first refused size found on 0.7.0); the point is
 * verified before it is used and searched for again when it has moved, so a
 * change of the engine that moves the boundary shows in the output of the
 * generator, and the committed cases always straddle the real one.
 */

import type { WireRequest } from "../dispatch.js";
import { AreaContext, request, type Area } from "./context.js";

const REFUSED = "ERR_ARITHMETIC_WORK_EXCEEDED";

interface Family {
  readonly file: string;
  readonly name: string;
  readonly hint: number;
  readonly low: number;
  readonly high: number;
  readonly offsets: readonly number[];
  readonly extra?: readonly number[];
  readonly make: (size: number) => WireRequest;
}

function codeOf(context: AreaContext, request1: WireRequest): string {
  const response = context.probe(request1);
  return response.ok ? "ok" : (response.error.code ?? response.error.name ?? "?");
}

function refused(context: AreaContext, make: (size: number) => WireRequest, size: number): boolean {
  return codeOf(context, make(size)) === REFUSED;
}

function findFlip(context: AreaContext, family: Family): number {
  const { make, hint, low, high } = family;
  if (hint > 1 && refused(context, make, hint) && !refused(context, make, hint - 1)) return hint;
  console.log(`  budget: the boundary of ${family.name} is not at ${hint} any more, searching`);
  let accepted = low;
  let refusedAt = high;
  if (refused(context, make, accepted) || !refused(context, make, refusedAt)) throw new Error(`budget: ${family.name} does not straddle the boundary between ${low} and ${high}`);
  while (refusedAt - accepted > 1) {
    const middle = Math.floor((accepted + refusedAt) / 2);
    if (refused(context, make, middle)) refusedAt = middle;
    else accepted = middle;
  }
  console.log(`  budget: ${family.name} first refused at ${refusedAt}`);
  return refusedAt;
}

const LARGE_ENGINE = { maxAstNodes: 4000, maxExpressionLength: 20000, maxAstDepth: 500, maxSignificantDigits: 500, maxNumericInputLength: 600 };

function decimalValue(digits: number, index: number): string {
  const leading = (index % 9) + 1;
  const tail = Array.from({ length: Math.max(0, digits - 2) }, (_, position) => String(((index + 3) * (position + 7)) % 10)).join("");
  return `${leading}.${(index * 7) % 10}${tail}`;
}

function names(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `q${index}`);
}

function productFormula(digits: number) {
  return (count: number): WireRequest => {
    const symbols = names(count);
    const inputs: Record<string, unknown> = {};
    symbols.forEach((symbol, index) => (inputs[symbol] = decimalValue(digits, index)));
    return request("engine.evaluateFormula", [symbols.join(" * "), inputs], LARGE_ENGINE);
  };
}

function divisionFormula(digits: number) {
  return (count: number): WireRequest => {
    const symbols = names(count);
    const inputs: Record<string, unknown> = {};
    symbols.forEach((symbol, index) => (inputs[symbol] = decimalValue(digits, index)));
    return request("engine.evaluateFormula", [symbols.join(" / "), inputs], LARGE_ENGINE);
  };
}

function continuedFraction(digits: number) {
  return (depth: number): WireRequest => {
    const symbols = names(depth);
    const inputs: Record<string, unknown> = {};
    symbols.forEach((symbol, index) => (inputs[symbol] = decimalValue(digits, index)));
    let formula = symbols[depth - 1] as string;
    for (let index = depth - 2; index >= 0; index -= 1) formula = `${symbols[index]} + 1 / (${formula})`;
    return request("engine.evaluateFormula", [formula, inputs], LARGE_ENGINE);
  };
}

function modelProduct(digits: number) {
  return (count: number): WireRequest => {
    const symbols = names(count);
    const quantities: Record<string, unknown> = {};
    symbols.forEach((symbol, index) => (quantities[symbol] = { estimate: decimalValue(digits, index), standardUncertainty: "0.001" }));
    return request("engine.evaluateMeasurementModel", [{ formula: symbols.join(" * "), quantities }], LARGE_ENGINE);
  };
}

function modelTypeASmall(count: number): WireRequest {
  const observations = Array.from({ length: count }, (_, index) => (index % 9) + 1);
  return request("engine.evaluateMeasurementModel", [{ formula: "x", quantities: { x: { repeatedObservations: observations } } }]);
}

function typeADigits(digits: number) {
  return (count: number): WireRequest =>
    request(
      "typeAFromRepeatedObservations",
      [Array.from({ length: count }, (_, index) => `0.${(index % 9) + 1}${"3".repeat(digits - 1)}`), { maxSignificantDigits: 5000, maxNumericInputLength: 5000 }],
    );
}

const FAMILIES: readonly Family[] = [
  { file: "model-type-a-small", name: "model, one quantity of n one-digit observations", hint: 104853, low: 90000, high: 120000, offsets: [-1, 0], extra: [2000], make: modelTypeASmall },
  { file: "type-a-digits", name: "Type A, 2400-digit observations", hint: 16, low: 2, high: 60, offsets: [-1, 0, 1], extra: [4], make: typeADigits(2400) },
  { file: "product", name: "product of n 10-digit inputs", hint: 331, low: 20, high: 450, offsets: [-1, 0], extra: [100], make: productFormula(10) },
  { file: "product", name: "product of n 24-digit inputs", hint: 178, low: 20, high: 250, offsets: [-2, -1, 0, 1], extra: [60], make: productFormula(24) },
  { file: "division", name: "chain of n divisions of 24-digit inputs", hint: 180, low: 20, high: 250, offsets: [-1, 0], extra: [], make: divisionFormula(24) },
  { file: "continued-fraction", name: "continued fraction of depth n, 24-digit inputs", hint: 140, low: 10, high: 250, offsets: [-1, 0], extra: [64], make: continuedFraction(24) },
  { file: "model-product", name: "model, product of n 24-digit quantities", hint: 49, low: 5, high: 100, offsets: [-1, 0], extra: [10], make: modelProduct(24) },
];

export const budgetArea: Area = {
  name: "budget",
  run(context: AreaContext): void {
    for (const family of FAMILIES) {
      const started = Date.now();
      let flip: number;
      try {
        flip = findFlip(context, family);
      } catch (error) {
        console.log(`  budget: ${family.name} skipped: ${(error as Error).message}`);
        continue;
      }
      const sizes = new Set<number>();
      for (const offset of family.offsets) sizes.add(flip + offset);
      for (const size of family.extra ?? []) if (size < flip + family.offsets[0]!) sizes.add(size);
      if (family.extra !== undefined) for (const size of family.extra) if (size > flip + (family.offsets[family.offsets.length - 1] ?? 0)) sizes.add(size);
      for (const size of [...sizes].sort((a, b) => a - b)) {
        if (size < 2) continue;
        context.add(family.file, family.make(size), { maxBytes: 400_000 });
      }
      console.log(`  budget: ${family.name}: boundary ${flip} (${Date.now() - started} ms)`);
    }
  },
};
