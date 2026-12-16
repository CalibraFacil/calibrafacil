import { formatNumber } from "./format";
import { convertMassValue, normalizeMassUnit } from "./mass-units";

export const STOCK_FORECAST_WINDOW_DAYS = 91;
export const STOCK_FORECAST_MIN_USES = 5;
export const STOCK_FORECAST_MIN_DAYS = 28;

export type StockForecast =
  | { kind: "no_use" }
  | { kind: "too_little_history"; used: number; minimum: number }
  | { kind: "weeks"; weeks: number };

export function stockForecast(input: {
  inStock: number;
  usedInWindow: number;
  daysSinceFirstUse: number | null;
}): StockForecast {
  if (input.usedInWindow === 0 || input.daysSinceFirstUse === null) {
    return { kind: "no_use" };
  }
  const observedDays = Math.min(
    STOCK_FORECAST_WINDOW_DAYS,
    input.daysSinceFirstUse,
  );
  if (
    input.usedInWindow < STOCK_FORECAST_MIN_USES ||
    observedDays < STOCK_FORECAST_MIN_DAYS
  ) {
    return {
      kind: "too_little_history",
      used: input.usedInWindow,
      minimum: STOCK_FORECAST_MIN_USES,
    };
  }
  const perWeek = input.usedInWindow / (observedDays / 7);
  return { kind: "weeks", weeks: Math.floor(input.inStock / perWeek) };
}

function plain(value: number): string {
  return formatNumber(value, { maxDecimals: 6, grouping: false });
}

function numericValue(value: string | number): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = value.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

export function capacityWithUnit(
  value: string | number | null,
  unit: string | null,
): string | null {
  if (value === null) return null;
  const text = String(value).trim();
  if (text === "") return null;
  const amount = numericValue(value);
  if (amount === null || !unit) return text;
  const mass = normalizeMassUnit(unit);
  if (mass === "g" && amount >= 1000) {
    const kg = convertMassValue(amount, "g", "kg");
    if (kg !== null) return `${plain(kg)} kg`;
  }
  if (mass === "mg" && amount >= 1000) {
    const g = convertMassValue(amount, "mg", "g");
    if (g !== null) return `${plain(g)} g`;
  }
  return `${plain(amount)} ${mass ?? unit}`;
}

export const AUTHORITY_REGISTRATION_SPEC_KEY = "inmetroRegistration";

export function instrumentAuthorityNumber(
  specifications: Record<string, unknown> | null,
): string | null {
  const value = specifications?.[AUTHORITY_REGISTRATION_SPEC_KEY];
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text === "" ? null : text;
}
