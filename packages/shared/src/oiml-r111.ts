import {
  ENGINE_WORKING_PRECISION,
  canonicalDecimalText,
  compareDecimals,
  decimalOfRational,
  divideRationals,
  exactDecimal,
  localizeDecimalText,
  multiplyDecimals,
  parseDecimal,
  plainDecimalText,
  rationalOfDecimal,
  roundToSignificantDigits,
  toExactDecimal,
  type ExactDecimal,
} from "./decimal";
import { isRecord } from "./record";
import { convertMassValue } from "./mass-units";

export const OIML_R111_CLASSES = [
  "E1",
  "E2",
  "F1",
  "F2",
  "M1",
  "M1-2",
  "M2",
  "M2-3",
  "M3",
] as const;

export type OimlR111Class = (typeof OIML_R111_CLASSES)[number];

type Row = readonly [string, readonly (string | null)[]];

const _ = null;

export const OIML_R111_MAXIMUM_PERMISSIBLE_ERRORS_MG: readonly Row[] = [
  [
    "5000000000",
    [
      _,
      _,
      "25000",
      "80000",
      "250000",
      "500000",
      "800000",
      "1600000",
      "2500000",
    ],
  ],
  [
    "2000000000",
    [_, _, "10000", "30000", "100000", "200000", "300000", "600000", "1000000"],
  ],
  [
    "1000000000",
    [
      _,
      "1600",
      "5000",
      "16000",
      "50000",
      "100000",
      "160000",
      "300000",
      "500000",
    ],
  ],
  [
    "500000000",
    [_, "800", "2500", "8000", "25000", "50000", "80000", "160000", "250000"],
  ],
  [
    "200000000",
    [_, "300", "1000", "3000", "10000", "20000", "30000", "60000", "100000"],
  ],
  [
    "100000000",
    [_, "160", "500", "1600", "5000", "10000", "16000", "30000", "50000"],
  ],
  [
    "50000000",
    ["25", "80", "250", "800", "2500", "5000", "8000", "16000", "25000"],
  ],
  ["20000000", ["10", "30", "100", "300", "1000", _, "3000", _, "10000"]],
  ["10000000", ["5.0", "16", "50", "160", "500", _, "1600", _, "5000"]],
  ["5000000", ["2.5", "8.0", "25", "80", "250", _, "800", _, "2500"]],
  ["2000000", ["1.0", "3.0", "10", "30", "100", _, "300", _, "1000"]],
  ["1000000", ["0.5", "1.6", "5.0", "16", "50", _, "160", _, "500"]],
  ["500000", ["0.25", "0.8", "2.5", "8.0", "25", _, "80", _, "250"]],
  ["200000", ["0.10", "0.3", "1.0", "3.0", "10", _, "30", _, "100"]],
  ["100000", ["0.05", "0.16", "0.5", "1.6", "5.0", _, "16", _, "50"]],
  ["50000", ["0.03", "0.10", "0.3", "1.0", "3.0", _, "10", _, "30"]],
  ["20000", ["0.025", "0.08", "0.25", "0.8", "2.5", _, "8.0", _, "25"]],
  ["10000", ["0.020", "0.06", "0.20", "0.6", "2.0", _, "6.0", _, "20"]],
  ["5000", ["0.016", "0.05", "0.16", "0.5", "1.6", _, "5.0", _, "16"]],
  ["2000", ["0.012", "0.04", "0.12", "0.4", "1.2", _, "4.0", _, "12"]],
  ["1000", ["0.010", "0.03", "0.10", "0.3", "1.0", _, "3.0", _, "10"]],
  ["500", ["0.008", "0.025", "0.08", "0.25", "0.8", _, "2.5", _, _]],
  ["200", ["0.006", "0.020", "0.06", "0.20", "0.6", _, "2.0", _, _]],
  ["100", ["0.005", "0.016", "0.05", "0.16", "0.5", _, "1.6", _, _]],
  ["50", ["0.004", "0.012", "0.04", "0.12", "0.4", _, _, _, _]],
  ["20", ["0.003", "0.010", "0.03", "0.10", "0.3", _, _, _, _]],
  ["10", ["0.003", "0.008", "0.025", "0.08", "0.25", _, _, _, _]],
  ["5", ["0.003", "0.006", "0.020", "0.06", "0.20", _, _, _, _]],
  ["2", ["0.003", "0.006", "0.020", "0.06", "0.20", _, _, _, _]],
  ["1", ["0.003", "0.006", "0.020", "0.06", "0.20", _, _, _, _]],
];

export function isOimlR111Class(value: unknown): value is OimlR111Class {
  return (
    typeof value === "string" &&
    OIML_R111_CLASSES.some((candidate) => candidate === value)
  );
}

export function oimlR111ClassOf(value: unknown): OimlR111Class | null {
  if (typeof value !== "string") return null;
  const compact = value
    .trim()
    .toUpperCase()
    .replace(/^CLASSE?\s*/u, "")
    .replace(/[–—]/gu, "-")
    .replace(/\s+/gu, "");
  return isOimlR111Class(compact) ? compact : null;
}

const NOMINAL = /^\s*([0-9]+(?:[.,][0-9]+)?)\s*(mg|g|kg)\s*$/iu;

export function nominalMassInMilligrams(
  nominal: unknown,
  fallbackUnit?: unknown,
): ExactDecimal | null {
  if (typeof nominal === "number") {
    const converted = convertMassValue(nominal, fallbackUnit, "mg");
    return converted === null ? null : toExactDecimal(converted);
  }
  if (typeof nominal !== "string") return null;
  const match = NOMINAL.exec(nominal);
  if (match) {
    const [, digits = "", unit = ""] = match;
    const converted = convertMassValue(
      digits.replace(",", "."),
      unit.toLowerCase(),
      "mg",
    );
    return converted === null ? null : toExactDecimal(converted);
  }
  const plain = parseDecimal(nominal.trim().replace(",", "."));
  if (plain === null) return null;
  const converted = convertMassValue(
    plainDecimalText(plain),
    fallbackUnit,
    "mg",
  );
  return converted === null ? null : toExactDecimal(converted);
}

function rowOf(nominalMg: ExactDecimal): Row | null {
  return (
    OIML_R111_MAXIMUM_PERMISSIBLE_ERRORS_MG.find(([nominal]) => {
      const value = parseDecimal(nominal);
      return value !== null && compareDecimals(value, nominalMg) === 0;
    }) ?? null
  );
}

export function oimlR111MaximumPermissibleErrorMg(
  nominalMg: ExactDecimal,
  weightClass: OimlR111Class,
): ExactDecimal | null {
  const row = rowOf(nominalMg);
  if (!row) return null;
  const text = row[1][OIML_R111_CLASSES.indexOf(weightClass)];
  return text == null ? null : parseDecimal(text);
}

export function oimlR111ClassForError(
  nominalMg: ExactDecimal,
  maximumErrorMg: ExactDecimal,
): OimlR111Class | null {
  const row = rowOf(nominalMg);
  if (!row) return null;
  const index = row[1].findIndex((text) => {
    const value = text == null ? null : parseDecimal(text);
    return value !== null && compareDecimals(value, maximumErrorMg) === 0;
  });
  return index < 0 ? null : (OIML_R111_CLASSES[index] ?? null);
}

export type WeightFitnessInput = {
  nominal: unknown;
  unit: unknown;
  uncertainty: unknown;
  coverageFactor: unknown;
  maxError?: unknown;
  weightClass?: unknown;
};

export type WeightFitness =
  | {
      kind: "fits" | "exceeds";
      weightClass: OimlR111Class | null;
      maximumPermissibleErrorMg: string;
      limitMg: string;
      uncertaintyAtTwoMg: string;
      basis: "class_table" | "stated_error";
    }
  | { kind: "unknown"; reason: "no_error" | "no_uncertainty" | "not_mass" };

function inMilligrams(value: unknown, unit: unknown): ExactDecimal | null {
  const converted = convertMassValue(value, unit, "mg");
  return converted === null ? null : toExactDecimal(converted);
}

function quotientText(numerator: ExactDecimal, divisor: ExactDecimal): string {
  return canonicalDecimalText(
    decimalOfRational(
      divideRationals(rationalOfDecimal(numerator), rationalOfDecimal(divisor)),
      ENGINE_WORKING_PRECISION,
    ),
  );
}

const TWO = exactDecimal(false, 2n, 0);
const THREE = exactDecimal(false, 3n, 0);
const SIX = exactDecimal(false, 6n, 0);

export function weightFitness(input: WeightFitnessInput): WeightFitness {
  const nominalMg = nominalMassInMilligrams(input.nominal, input.unit);
  if (nominalMg === null) return { kind: "unknown", reason: "not_mass" };
  const uncertaintyMg = inMilligrams(input.uncertainty, input.unit);
  const coverageFactor = toExactDecimal(input.coverageFactor);
  if (
    uncertaintyMg === null ||
    coverageFactor === null ||
    coverageFactor.negative ||
    coverageFactor.coefficient === 0n
  ) {
    return { kind: "unknown", reason: "no_uncertainty" };
  }
  const declaredClass = oimlR111ClassOf(input.weightClass);
  const statedErrorMg =
    input.maxError == null ? null : inMilligrams(input.maxError, input.unit);
  const tableError =
    declaredClass === null
      ? null
      : oimlR111MaximumPermissibleErrorMg(nominalMg, declaredClass);
  const errorMg = tableError ?? statedErrorMg;
  if (errorMg === null || errorMg.coefficient === 0n) {
    return { kind: "unknown", reason: "no_error" };
  }
  const weightClass =
    declaredClass ??
    (statedErrorMg === null
      ? null
      : oimlR111ClassForError(nominalMg, statedErrorMg));
  const exceeds =
    compareDecimals(
      multiplyDecimals(SIX, uncertaintyMg),
      multiplyDecimals(coverageFactor, errorMg),
    ) > 0;
  return {
    kind: exceeds ? "exceeds" : "fits",
    weightClass,
    maximumPermissibleErrorMg: canonicalDecimalText(errorMg),
    limitMg: quotientText(errorMg, THREE),
    uncertaintyAtTwoMg: quotientText(
      multiplyDecimals(TWO, uncertaintyMg),
      coverageFactor,
    ),
    basis: tableError === null ? "stated_error" : "class_table",
  };
}

export const WEIGHT_FITNESS_SIGNIFICANT_DIGITS = 2;

export function weightFitnessFigure(milligrams: string): string {
  const exact = toExactDecimal(milligrams);
  if (exact === null) return milligrams;
  return localizeDecimalText(
    plainDecimalText(
      roundToSignificantDigits(
        exact,
        WEIGHT_FITNESS_SIGNIFICANT_DIGITS,
        "half-even",
      ),
    ),
  );
}

export type CompositionReferenceBasis = "certificate" | "nominal_tolerance";

export type UnfitCompositionWeight = {
  readonly table: string;
  readonly row: number;
  readonly column: string;
  readonly basis: CompositionReferenceBasis;
  readonly nominal: string;
  readonly unit: string;
  readonly weightClass: OimlR111Class | null;
  readonly uncertaintyAtTwoMg: string;
  readonly limitMg: string;
};

function compositionColumns(
  dataFields: unknown,
): { table: string; column: string; basis: CompositionReferenceBasis }[] {
  if (!Array.isArray(dataFields)) return [];
  return dataFields.flatMap((field) => {
    if (!isRecord(field) || typeof field.key !== "string") return [];
    const table = field.key;
    const columns = Array.isArray(field.columns) ? field.columns : [];
    return columns.flatMap((column) => {
      if (!isRecord(column) || typeof column.key !== "string") return [];
      const config = isRecord(column.massComposition)
        ? column.massComposition
        : null;
      if (config === null) return [];
      return [
        {
          table,
          column: column.key,
          basis:
            config.referenceBasis === "nominal_tolerance"
              ? ("nominal_tolerance" as const)
              : ("certificate" as const),
        },
      ];
    });
  });
}

export function unfitCompositionWeights(
  dataFields: unknown,
  data: unknown,
): UnfitCompositionWeight[] {
  if (!isRecord(data)) return [];
  return compositionColumns(dataFields).flatMap(({ table, column, basis }) => {
    const rows = Array.isArray(data[table]) ? data[table] : [];
    return rows.flatMap((row, index) => {
      const cell = isRecord(row) ? row[column] : null;
      if (
        !isRecord(cell) ||
        cell.kind !== "mass_standard_composition" ||
        !Array.isArray(cell.items)
      ) {
        return [];
      }
      return cell.items.flatMap((item) => {
        if (!isRecord(item)) return [];
        const fitness = weightFitness({
          nominal: item.nominal,
          unit: item.unit,
          uncertainty: item.uncertainty,
          coverageFactor: item.coverageFactor,
          maxError: item.maxError,
          weightClass: item.profileClass,
        });
        if (fitness.kind !== "exceeds") return [];
        return [
          {
            table,
            row: index,
            column,
            basis,
            nominal: String(item.nominal),
            unit: typeof item.unit === "string" ? item.unit : "",
            weightClass: fitness.weightClass,
            uncertaintyAtTwoMg: fitness.uncertaintyAtTwoMg,
            limitMg: fitness.limitMg,
          },
        ];
      });
    });
  });
}
