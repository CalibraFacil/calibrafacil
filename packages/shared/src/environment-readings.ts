import { compareDecimals, toExactDecimal } from "./decimal/exact";

export type EnvironmentReadings = {
  temperature: string | null;
  humidity: string | null;
  pressure: string | null;
};

export type EnvironmentRange = {
  min: number | string | null | undefined;
  max: number | string | null | undefined;
};

export const ENVIRONMENT_READING_KEYS = [
  "temperature",
  "humidity",
  "pressure",
] as const;

export type EnvironmentReadingKey = (typeof ENVIRONMENT_READING_KEYS)[number];

export function isReadingOutsideRange(
  reading: unknown,
  range: EnvironmentRange | null | undefined,
): boolean {
  if (!range) return false;
  const value = toExactDecimal(reading);
  const min = toExactDecimal(range.min);
  const max = toExactDecimal(range.max);
  if (value === null || min === null || max === null) return false;
  return compareDecimals(value, min) < 0 || compareDecimals(value, max) > 0;
}

export function readingsWithinRanges(
  readings: Partial<Record<EnvironmentReadingKey, unknown>>,
  ranges:
    | Partial<Record<EnvironmentReadingKey, EnvironmentRange | undefined>>
    | null
    | undefined,
): boolean {
  if (!ranges) return true;
  return ENVIRONMENT_READING_KEYS.every(
    (key) => !isReadingOutsideRange(readings[key], ranges[key]),
  );
}
