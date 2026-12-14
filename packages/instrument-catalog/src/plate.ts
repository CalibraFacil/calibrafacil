import { familyStem } from "./keys";
import type { ModelPlate, PlateBound } from "./types";

export type PlateSuggestionKey =
  | "class"
  | "max"
  | "e"
  | "d"
  | "min"
  | "n"
  | "temperature"
  | (string & {});

export type PlateSuggestion = {
  key: PlateSuggestionKey;
  bound?: PlateBound;
  text?: string;
  take?: { value: number | string; unit?: string };
};

function exactValue(bound: PlateBound | undefined): number | undefined {
  if (!bound || bound.from === undefined) return undefined;
  return bound.from === bound.to ? bound.from : undefined;
}

export function plateSuggestions(
  plate: ModelPlate | null | undefined,
): PlateSuggestion[] {
  if (!plate) return [];
  const out: PlateSuggestion[] = [];
  const classes = plate.classes ?? [];
  if (classes.length > 0) {
    const only = classes.length === 1 ? classes[0] : undefined;
    out.push({
      key: "class",
      text: classes.join(" / "),
      ...(only === undefined ? {} : { take: { value: only } }),
    });
  }
  const pushBound = (
    key: PlateSuggestionKey,
    bound: PlateBound | undefined,
  ) => {
    if (!bound || (bound.from === undefined && bound.to === undefined)) return;
    const value = exactValue(bound);
    out.push({
      key,
      bound,
      ...(value === undefined ? {} : { take: { value, unit: bound.unit } }),
    });
  };
  pushBound("max", plate.max);
  pushBound("e", plate.e);
  if (plate.dEqualsE) out.push({ key: "d", text: "d = e" });
  else pushBound("d", plate.d);
  if (plate.minLoad) out.push({ key: "min", text: plate.minLoad });
  pushBound("n", plate.n);
  for (const [key, value] of Object.entries(plate.fields ?? {})) {
    const unit = plate.fieldUnits?.[key];
    if (typeof value === "number") {
      out.push({
        key,
        bound: { from: value, to: value, unit: unit ?? "" },
        take: unit === undefined ? { value } : { value, unit },
      });
    } else {
      out.push({ key, text: value, take: { value } });
    }
  }
  if (plate.temperature) {
    out.push({
      key: "temperature",
      bound: {
        from: plate.temperature.from,
        to: plate.temperature.to,
        unit: "°C",
      },
    });
  }
  return out;
}

export function modelDisplayName(name: string, family: boolean): string {
  if (!family) return name;
  const stem = familyStem(name);
  return stem.includes("…") ? stem : `${stem}…`;
}

const GRAMS_PER_UNIT: Readonly<Record<string, number>> = {
  mg: 0.001,
  g: 1,
  kg: 1000,
  t: 1_000_000,
};

export function isPlateMassUnit(unit: string): boolean {
  return Object.hasOwn(GRAMS_PER_UNIT, unit);
}

export function convertPlateMass(
  value: number,
  from: string,
  to: string,
): number | null {
  const fromGrams = GRAMS_PER_UNIT[from];
  const toGrams = GRAMS_PER_UNIT[to];
  if (fromGrams === undefined || toGrams === undefined) return null;
  return Number(((value * fromGrams) / toGrams).toPrecision(12));
}

const IN_E = /^(\d+(?:[.,]\d+)?) ?[.·×*]? ?e ?[0-9]?$/;

export function minimumLoadInE(text: string): number | null {
  const match = IN_E.exec(text.trim().replace(/\s+/g, " "));
  if (!match?.[1]) return null;
  const count = Number(match[1].replace(",", "."));
  return Number.isFinite(count) ? count : null;
}
