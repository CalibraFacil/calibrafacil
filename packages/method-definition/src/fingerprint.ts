import {
  canonicalDecimalText,
  sha256Text,
} from "@calibra-facil/math-engine/client";

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function hasLoneSurrogate(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        index += 1;
        continue;
      }
      return true;
    }
    if (unit >= 0xdc00 && unit <= 0xdfff) return true;
  }
  return false;
}

function canonicalString(text: string): string {
  if (hasLoneSurrogate(text)) {
    throw new TypeError("canonical JSON cannot hold a lone surrogate");
  }
  return JSON.stringify(text);
}

function canonicalNumber(value: number): string {
  if (!Number.isFinite(value)) {
    throw new TypeError(`canonical JSON cannot hold ${String(value)}`);
  }
  const text = canonicalDecimalText(String(value));
  if (text === undefined) {
    throw new TypeError(`canonical JSON cannot hold ${String(value)}`);
  }
  return canonicalString(text);
}

function write(value: unknown, seen: Set<object>): string | undefined {
  if (value === undefined) return undefined;
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return canonicalString(value);
  if (typeof value === "number") return canonicalNumber(value);
  if (typeof value !== "object") {
    throw new TypeError(`canonical JSON cannot hold a ${typeof value}`);
  }
  if (seen.has(value))
    throw new TypeError("canonical JSON cannot hold a cycle");
  seen.add(value);
  let text: string;
  if (Array.isArray(value)) {
    text = `[${value.map((item) => write(item, seen) ?? "null").join(",")}]`;
  } else {
    const members: string[] = [];
    for (const key of Object.keys(value).sort(compareCodeUnits)) {
      const member = write(Reflect.get(value, key), seen);
      if (member !== undefined)
        members.push(`${canonicalString(key)}:${member}`);
    }
    text = `{${members.join(",")}}`;
  }
  seen.delete(value);
  return text;
}

export function canonicalJson(value: unknown): string {
  return write(value, new Set()) ?? "null";
}

export function fingerprintText(text: string, prefix = "cf-sha256"): string {
  return `${prefix}:${sha256Text(text)}`;
}

export function fingerprintJson(value: unknown, prefix?: string): string {
  return fingerprintText(canonicalJson(value), prefix);
}
