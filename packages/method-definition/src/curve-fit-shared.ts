import type {
  DecimalText,
  DegreesOfFreedomText,
  JointQuantity,
  ModelInput,
  ModelResult,
  Relationship,
} from "@calibra-facil/math-engine";
import {
  addDecimals,
  canonicalDecimalText,
  compareDecimalText,
  multiplyDecimals,
  toExactDecimal,
  type ExactDecimal,
} from "@calibra-facil/shared/decimal";

import { decimalOf } from "./decimal";
import type { CurveFitPoint, CurveFitSharedQuantity } from "./types";

const SHARED_PREFIX = "shared_";

export type PointModel = {
  readonly result: ModelResult;
  readonly request: ModelInput;
};

function exact(value: DecimalText): ExactDecimal {
  const read = toExactDecimal(value);
  if (read === null) throw new Error(`${value} is not an engine figure`);
  return read;
}

function written(value: ExactDecimal): DecimalText {
  const text = decimalOf(canonicalDecimalText(value));
  if (text === null) throw new Error("a figure beyond the engine's range");
  return text;
}

function exactSum(values: readonly DecimalText[]): DecimalText {
  const zero = toExactDecimal("0");
  if (zero === null) throw new Error("zero is a decimal");
  return written(
    values.reduce((total, value) => addDecimals(total, exact(value)), zero),
  );
}

function exactProduct(a: DecimalText, b: DecimalText): DecimalText {
  return written(multiplyDecimals(exact(a), exact(b)));
}

export type PointParts = {
  readonly ownVariance: DecimalText;
  readonly sharedVariance: DecimalText;
  readonly influences: Record<string, DecimalText>;
};

export function pointParts(
  model: ModelResult,
  shared: readonly string[],
): PointParts {
  const own: DecimalText[] = [];
  const shares: DecimalText[] = [];
  const influences: Record<string, DecimalText> = {};
  for (const entry of model.budget) {
    if (!shared.includes(entry.symbol)) {
      own.push(entry.contribution);
      continue;
    }
    if (entry.share !== null) shares.push(entry.share);
    const influence = exactProduct(
      entry.sensitivity,
      entry.standardUncertainty,
    );
    if (influence !== "0") influences[entry.symbol] = influence;
  }
  return {
    ownVariance: exactSum(own),
    sharedVariance: exactSum(shares),
    influences,
  };
}

function leastDegreesOfFreedom(
  models: readonly ModelResult[],
  symbol: string,
): DegreesOfFreedomText {
  let least: DegreesOfFreedomText = "Infinity";
  for (const model of models) {
    const entry = model.budget.find((line) => line.symbol === symbol);
    if (entry === undefined || entry.degreesOfFreedom === "Infinity") continue;
    if (
      least === "Infinity" ||
      compareDecimalText(entry.degreesOfFreedom, least) < 0
    ) {
      least = entry.degreesOfFreedom;
    }
  }
  return least;
}

export type SharedStatement = {
  readonly quantities: CurveFitSharedQuantity[];
  readonly relationships: { between: [string, string]; value: DecimalText }[];
};

export function sharedStatement(
  points: readonly CurveFitPoint[],
  models: readonly PointModel[],
): SharedStatement | null {
  const symbols = [
    ...new Set(points.flatMap((point) => Object.keys(point.influences ?? {}))),
  ].sort();
  const quantities = symbols.map((symbol) => ({
    symbol,
    degreesOfFreedom: leastDegreesOfFreedom(
      models.map((model) => model.result),
      symbol,
    ),
  }));
  const relationships = new Map<
    string,
    { between: [string, string]; value: DecimalText }
  >();
  for (const model of models) {
    for (const relationship of model.request.relationships ?? []) {
      const [a, b] = [...relationship.between].sort();
      if (a === undefined || b === undefined) continue;
      if (!symbols.includes(a) || !symbols.includes(b)) continue;
      const value = decimalOf(relationship.value);
      if (value === null || relationship.kind !== "correlation") return null;
      const known = relationships.get(`${a}|${b}`);
      if (known !== undefined && known.value !== value) return null;
      relationships.set(`${a}|${b}`, { between: [a, b], value });
    }
  }
  return { quantities, relationships: [...relationships.values()] };
}

export function sharedQuantityName(symbol: string): string {
  return `${SHARED_PREFIX}${symbol}`;
}

export function sharedRequest(statement: SharedStatement): {
  quantities?: Record<string, JointQuantity>;
  relationships?: Relationship[];
} {
  if (statement.quantities.length === 0) return {};
  const quantities: Record<string, JointQuantity> = {};
  for (const { symbol, degreesOfFreedom } of statement.quantities) {
    quantities[sharedQuantityName(symbol)] = {
      estimate: "0",
      ...(degreesOfFreedom === "Infinity" ? {} : { degreesOfFreedom }),
      uncertainty: { kind: "standard", standardUncertainty: "1" },
    };
  }
  return {
    quantities,
    ...(statement.relationships.length === 0
      ? {}
      : {
          relationships: statement.relationships.map((relationship) => ({
            kind: "correlation" as const,
            between: [
              sharedQuantityName(relationship.between[0]),
              sharedQuantityName(relationship.between[1]),
            ] as const,
            value: relationship.value,
          })),
        }),
  };
}
