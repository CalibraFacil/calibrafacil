export type QuantityKind =
  | "mass"
  | "length"
  | "temperature"
  | "pressure"
  | "volume"
  | "time"
  | "torque"
  | "humidity"
  | "force"
  | "voltage"
  | "current"
  | "resistance"
  | "frequency";

export type MeasurementUnit =
  | "mg"
  | "g"
  | "kg"
  | "µm"
  | "mm"
  | "cm"
  | "m"
  | "°C"
  | "°F"
  | "K"
  | "Pa"
  | "kPa"
  | "MPa"
  | "bar"
  | "psi"
  | "kgf/cm²"
  | "mmHg"
  | "inHg"
  | "µL"
  | "mL"
  | "L"
  | "m³"
  | "ms"
  | "s"
  | "min"
  | "h"
  | "N·m"
  | "kgf·m"
  | "%RH"
  | "N"
  | "kN"
  | "kgf"
  | "µV"
  | "mV"
  | "V"
  | "kV"
  | "µA"
  | "mA"
  | "A"
  | "Ω"
  | "kΩ"
  | "MΩ"
  | "Hz"
  | "kHz"
  | "MHz"
  | "rpm";

export type UnitDef = {
  kind: QuantityKind;
  toCanonical: { factor: string; offset?: string };
};

export const CANONICAL_BY_KIND = {
  mass: "g",
  length: "mm",
  temperature: "°C",
  pressure: "kPa",
  volume: "µL",
  time: "s",
  torque: "N·m",
  humidity: "%RH",
  force: "N",
  voltage: "V",
  current: "A",
  resistance: "Ω",
  frequency: "Hz",
} as const satisfies Record<QuantityKind, MeasurementUnit>;

export const UNIT_REGISTRY = {
  mg: { kind: "mass", toCanonical: { factor: "0.001" } },
  g: { kind: "mass", toCanonical: { factor: "1" } },
  kg: { kind: "mass", toCanonical: { factor: "1000" } },
  µm: { kind: "length", toCanonical: { factor: "0.001" } },
  mm: { kind: "length", toCanonical: { factor: "1" } },
  cm: { kind: "length", toCanonical: { factor: "10" } },
  m: { kind: "length", toCanonical: { factor: "1000" } },
  "°C": { kind: "temperature", toCanonical: { factor: "1", offset: "0" } },
  "°F": {
    kind: "temperature",
    toCanonical: { factor: "5/9", offset: "-160/9" },
  },
  K: { kind: "temperature", toCanonical: { factor: "1", offset: "-273.15" } },
  Pa: { kind: "pressure", toCanonical: { factor: "0.001" } },
  kPa: { kind: "pressure", toCanonical: { factor: "1" } },
  MPa: { kind: "pressure", toCanonical: { factor: "1000" } },
  bar: { kind: "pressure", toCanonical: { factor: "100" } },
  psi: { kind: "pressure", toCanonical: { factor: "4.4482216152605/0.64516" } },
  "kgf/cm²": { kind: "pressure", toCanonical: { factor: "98.0665" } },
  mmHg: { kind: "pressure", toCanonical: { factor: "0.133322387415" } },
  inHg: { kind: "pressure", toCanonical: { factor: "3.386388640341" } },
  µL: { kind: "volume", toCanonical: { factor: "1" } },
  mL: { kind: "volume", toCanonical: { factor: "1000" } },
  L: { kind: "volume", toCanonical: { factor: "1000000" } },
  "m³": { kind: "volume", toCanonical: { factor: "1000000000" } },
  ms: { kind: "time", toCanonical: { factor: "0.001" } },
  s: { kind: "time", toCanonical: { factor: "1" } },
  min: { kind: "time", toCanonical: { factor: "60" } },
  h: { kind: "time", toCanonical: { factor: "3600" } },
  "N·m": { kind: "torque", toCanonical: { factor: "1" } },
  "kgf·m": { kind: "torque", toCanonical: { factor: "9.80665" } },
  "%RH": { kind: "humidity", toCanonical: { factor: "1" } },
  N: { kind: "force", toCanonical: { factor: "1" } },
  kN: { kind: "force", toCanonical: { factor: "1000" } },
  kgf: { kind: "force", toCanonical: { factor: "9.80665" } },
  µV: { kind: "voltage", toCanonical: { factor: "0.000001" } },
  mV: { kind: "voltage", toCanonical: { factor: "0.001" } },
  V: { kind: "voltage", toCanonical: { factor: "1" } },
  kV: { kind: "voltage", toCanonical: { factor: "1000" } },
  µA: { kind: "current", toCanonical: { factor: "0.000001" } },
  mA: { kind: "current", toCanonical: { factor: "0.001" } },
  A: { kind: "current", toCanonical: { factor: "1" } },
  Ω: { kind: "resistance", toCanonical: { factor: "1" } },
  kΩ: { kind: "resistance", toCanonical: { factor: "1000" } },
  MΩ: { kind: "resistance", toCanonical: { factor: "1000000" } },
  Hz: { kind: "frequency", toCanonical: { factor: "1" } },
  kHz: { kind: "frequency", toCanonical: { factor: "1000" } },
  MHz: { kind: "frequency", toCanonical: { factor: "1000000" } },
  rpm: { kind: "frequency", toCanonical: { factor: "1/60" } },
} as const satisfies Record<MeasurementUnit, UnitDef>;

const ALL_UNITS: MeasurementUnit[] =
  Object.keys(UNIT_REGISTRY).filter(isMeasurementUnit);

export const MEASUREMENT_UNITS: readonly MeasurementUnit[] = ALL_UNITS;

export function isMeasurementUnit(value: unknown): value is MeasurementUnit {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(UNIT_REGISTRY, value)
  );
}

export function unitKind(unit: unknown): QuantityKind | null {
  const normalized = normalizeUnitToken(unit);
  return normalized ? UNIT_REGISTRY[normalized].kind : null;
}

export function canonicalUnitFor(kind: QuantityKind): MeasurementUnit {
  return CANONICAL_BY_KIND[kind];
}

export function unitsForKind(kind: QuantityKind): MeasurementUnit[] {
  return ALL_UNITS.filter((unit) => UNIT_REGISTRY[unit].kind === kind);
}

const EXACT_ALIASES: Record<string, MeasurementUnit> = {
  ºC: "°C",
  ºF: "°F",
  C: "°C",
  F: "°F",
};

const LOWER_ALIASES: Record<string, MeasurementUnit> = {
  mg: "mg",
  g: "g",
  kg: "kg",
  µm: "µm",
  μm: "µm",
  um: "µm",
  mm: "mm",
  cm: "cm",
  m: "m",
  "°c": "°C",
  ºc: "°C",
  celsius: "°C",
  "°f": "°F",
  ºf: "°F",
  fahrenheit: "°F",
  k: "K",
  kelvin: "K",
  pa: "Pa",
  kpa: "kPa",
  mpa: "MPa",
  bar: "bar",
  psi: "psi",
  "kgf/cm²": "kgf/cm²",
  "kgf/cm2": "kgf/cm²",
  "kgf/cm^2": "kgf/cm²",
  mmhg: "mmHg",
  inhg: "inHg",
  µl: "µL",
  μl: "µL",
  ul: "µL",
  ml: "mL",
  l: "L",
  "m³": "m³",
  m3: "m³",
  "m^3": "m³",
  ms: "ms",
  s: "s",
  sec: "s",
  min: "min",
  h: "h",
  hr: "h",
  "n·m": "N·m",
  "n.m": "N·m",
  nm: "N·m",
  "n m": "N·m",
  "kgf·m": "kgf·m",
  "kgf.m": "kgf·m",
  kgfm: "kgf·m",
  "kgf m": "kgf·m",
  "%rh": "%RH",
  "% rh": "%RH",
  "%ur": "%RH",
  n: "N",
  newton: "N",
  newtons: "N",
  kn: "kN",
  kgf: "kgf",
  kgforca: "kgf",
  µv: "µV",
  μv: "µV",
  uv: "µV",
  mv: "mV",
  v: "V",
  volt: "V",
  volts: "V",
  kv: "kV",
  µa: "µA",
  μa: "µA",
  ua: "µA",
  ma: "mA",
  a: "A",
  amp: "A",
  amps: "A",
  ampere: "A",
  amperes: "A",
  ω: "Ω",
  ohm: "Ω",
  ohms: "Ω",
  kω: "kΩ",
  kohm: "kΩ",
  megohm: "MΩ",
  megaohm: "MΩ",
  hz: "Hz",
  hertz: "Hz",
  khz: "kHz",
  mhz: "MHz",
  rpm: "rpm",
};

export function normalizeUnitToken(unit: unknown): MeasurementUnit | null {
  if (typeof unit !== "string") return null;
  const trimmed = unit.trim();
  if (trimmed === "") return null;

  if (isMeasurementUnit(trimmed)) return trimmed;

  const exact = EXACT_ALIASES[trimmed];
  if (exact) return exact;

  const lower = trimmed.toLowerCase();
  const alias = LOWER_ALIASES[lower];
  return alias ?? null;
}
