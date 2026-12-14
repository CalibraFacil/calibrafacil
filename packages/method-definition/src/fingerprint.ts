import { stableHash } from "@calibra-facil/math-engine";

function normalizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeJsonValue);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = Object.fromEntries(Object.entries(value));
    const normalized: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const item = record[key];
      if (item !== undefined) normalized[key] = normalizeJsonValue(item);
    }
    return normalized;
  }
  if (typeof value === "number" && Object.is(value, -0)) return 0;
  return value;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalizeJsonValue(value));
}

function fingerprintText(text: string, prefix = "cf-sha256"): string {
  return `${prefix}:${stableHash(text)}`;
}

export function fingerprintJson(value: unknown, prefix?: string): string {
  return fingerprintText(canonicalJson(value), prefix);
}
