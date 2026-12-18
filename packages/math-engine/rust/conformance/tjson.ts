/**
 * TJSON, the value encoding of the conformance wire protocol (README, "Values").
 *
 * `encode` turns a JavaScript value into a JSON value, with a tagged object
 * `{"$js": ...}` for what JSON cannot say; `decode` turns one back into a value
 * that the reference treats as the original. "Treats as" is the contract, not
 * identity: an accessor property comes back as a real getter (that returns 1),
 * a hole as a real hole, a class instance as an instance of a throwaway class
 * whose `Object.prototype.toString` tag is the one it had, with its own
 * enumerable properties defined on it, a symbol as `Symbol(description)`.
 *
 * Property descriptors are read, never the properties: a getter is not run.
 *
 * What is not on the wire: a Proxy, a cycle, a structure too deep or too long, a
 * plain object with an own non-enumerable data property, an array with an own
 * string key other than its indices and `length`, an array element that is not
 * enumerable. Each throws `UnencodableValueError`.
 */

import { types } from "node:util";

/** The value cannot be put on the wire: a Proxy, a cycle, a structure too deep or too long. */
export class UnencodableValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnencodableValueError";
  }
}

/** The JSON handed to `decode` is not something `encode` writes. */
export class WireFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WireFormatError";
  }
}

const MAX_DEPTH = 2000;
const MAX_ARRAY_LENGTH = 1_000_000;

export type WireTag = { readonly $js: string; readonly [key: string]: unknown };

function tag(kind: string, extra: Record<string, unknown> = {}): WireTag {
  return { $js: kind, ...extra };
}

function defineData(target: object, key: string, value: unknown): void {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

function isAccessor(descriptor: PropertyDescriptor): boolean {
  return "get" in descriptor || "set" in descriptor;
}

/** A string the wire can carry: UTF-16 with no lone surrogate (the reference counts code units, the Rust side holds Unicode text). */
export function isWellFormedString(text: string): boolean {
  return !/\p{Cs}/u.test(text);
}

const STRING_ESCAPE = /\\(?:u([dD][89a-fA-F][0-9a-fA-F]{2})|[\s\S])/gu;

/**
 * Whether a line of JSON text holds a `\uD800`-`\uDFFF` escape that is not half of a
 * pair. `JSON.stringify` writes a lone surrogate that way (and a pair as the character), so
 * such a line cannot be read by a reader of Unicode text: it is a documented divergence of
 * the reference (it slices inside a surrogate pair, or reports half an emoji as a token),
 * not a case. Escaped backslashes are skipped, so the text `\\ud800` is not one.
 */
export function hasLoneSurrogateEscape(line: string): boolean {
  if (!line.includes("\\u")) return false;
  let pendingHigh = false;
  let previousEnd = -1;
  for (const match of line.matchAll(STRING_ESCAPE)) {
    const unit = match[1];
    const adjacent = match.index === previousEnd;
    previousEnd = match.index + match[0].length;
    const code = unit === undefined ? undefined : Number.parseInt(unit, 16);
    const isLow = code !== undefined && code >= 0xdc00;
    if (pendingHigh && !(adjacent && isLow)) return true;
    if (code === undefined) pendingHigh = false;
    else if (!isLow) pendingHigh = true;
    else if (!pendingHigh) return true;
    else pendingHigh = false;
  }
  return pendingHigh;
}

export function encode(value: unknown): unknown {
  return encodeValue(value, new Set<object>(), 0);
}

function encodeValue(value: unknown, ancestors: Set<object>, depth: number): unknown {
  switch (typeof value) {
    case "string":
    case "boolean":
      return value;
    case "number":
      if (Number.isNaN(value)) return tag("NaN");
      if (value === Number.POSITIVE_INFINITY) return tag("Infinity");
      if (value === Number.NEGATIVE_INFINITY) return tag("-Infinity");
      if (Object.is(value, -0)) return tag("-0");
      return value;
    case "undefined":
      return tag("undefined");
    case "bigint":
      return tag("bigint", { text: value.toString() });
    case "symbol":
      return value.description === undefined ? tag("symbol") : tag("symbol", { description: value.description });
    case "function":
      return tag("function");
    case "object":
      break;
    default:
      throw new UnencodableValueError(`unknown typeof ${typeof value}`);
  }
  if (value === null) return null;
  if (types.isProxy(value)) throw new UnencodableValueError("a Proxy cannot be inspected safely");
  if (ancestors.has(value)) throw new UnencodableValueError("cyclic structure");
  if (depth >= MAX_DEPTH) throw new UnencodableValueError(`structure deeper than ${MAX_DEPTH}`);
  ancestors.add(value);
  try {
    if (Array.isArray(value)) return encodeArray(value, ancestors, depth);
    const prototype = Object.getPrototypeOf(value);
    if (prototype === Object.prototype || prototype === null) return encodePlainObject(value, ancestors, depth);
    const objectTagName = objectTag(value);
    const entries = encodeEntries(value, Object.keys(value), ancestors, depth);
    return entries.length === 0 ? tag("object", { tag: objectTagName }) : tag("object", { tag: objectTagName, entries });
  } finally {
    ancestors.delete(value);
  }
}

function objectTag(value: object): string {
  try {
    return Object.prototype.toString.call(value).slice(8, -1);
  } catch (error) {
    throw new UnencodableValueError(`the tag of the object cannot be read: ${String(error)}`);
  }
}

function isArrayIndexKey(key: string, length: number): boolean {
  return /^(?:0|[1-9]\d*)$/u.test(key) && Number(key) < length;
}

function encodeArray(value: readonly unknown[], ancestors: Set<object>, depth: number): unknown[] {
  const length = value.length;
  if (length > MAX_ARRAY_LENGTH) throw new UnencodableValueError(`array longer than ${MAX_ARRAY_LENGTH}`);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === "string" && key !== "length" && !isArrayIndexKey(key, length)) {
      throw new UnencodableValueError(`an array has an own property ${JSON.stringify(key)} besides its elements and length, which a JSON array cannot carry`);
    }
  }
  const out: unknown[] = new Array<unknown>(length);
  for (let index = 0; index < length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, index);
    if (descriptor === undefined) out[index] = tag("hole");
    else if (descriptor.enumerable !== true) throw new UnencodableValueError(`element ${index} of an array is not enumerable`);
    else if (isAccessor(descriptor)) out[index] = tag("accessor");
    else out[index] = encodeValue(descriptor.value, ancestors, depth + 1);
  }
  return out;
}

function encodeEntries(value: object, keys: readonly string[], ancestors: Set<object>, depth: number): [string, unknown][] {
  const entries: [string, unknown][] = [];
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined) continue;
    entries.push([key, isAccessor(descriptor) ? tag("accessor") : encodeValue(descriptor.value, ancestors, depth + 1)]);
  }
  return entries;
}

function encodePlainObject(value: object, ancestors: Set<object>, depth: number): unknown {
  // Every own string key, in `Reflect.ownKeys` order, enumerable or not: it is
  // the order `Object.getOwnPropertyDescriptors` gives the reference's accessor
  // check, which names the first accessor it meets.
  const entries: [string, unknown][] = [];
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string") continue;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined) continue;
    if (descriptor.enumerable === true) {
      entries.push([key, isAccessor(descriptor) ? tag("accessor") : encodeValue(descriptor.value, ancestors, depth + 1)]);
      continue;
    }
    if (!isAccessor(descriptor)) {
      throw new UnencodableValueError(`a plain object has a non-enumerable data property ${JSON.stringify(key)}`);
    }
    entries.push([key, tag("accessor", { enumerable: false })]);
  }
  if (entries.some(([key]) => key === "$js")) return tag("record", { entries });
  const out: Record<string, unknown> = {};
  for (const [key, encoded] of entries) defineData(out, key, encoded);
  return out;
}

const throwawayClasses = new Map<string, new () => object>();

function throwawayInstance(objectTagName: string): object {
  let ctor = throwawayClasses.get(objectTagName);
  if (ctor === undefined) {
    class WireObject {}
    if (objectTagName !== "Object") {
      Object.defineProperty(WireObject.prototype, Symbol.toStringTag, { value: objectTagName, configurable: true });
    }
    ctor = WireObject;
    throwawayClasses.set(objectTagName, ctor);
  }
  return new ctor();
}

function instanceForTag(objectTagName: string): object {
  switch (objectTagName) {
    case "Date":
      return new Date(0);
    case "Map":
      return new Map();
    case "Number":
      return new Number(1);
    case "String":
      return new String("");
    default:
      return throwawayInstance(objectTagName);
  }
}

function isRecordObject(json: unknown): json is Record<string, unknown> {
  return typeof json === "object" && json !== null && !Array.isArray(json);
}

function hasKey(json: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(json, key);
}

function exactKeys(json: Record<string, unknown>, expected: readonly string[]): void {
  const keys = Object.keys(json);
  if (keys.length !== expected.length || !expected.every((key) => hasKey(json, key))) {
    throw new WireFormatError(`a ${String(json.$js)} tag has the keys ${JSON.stringify(expected)}, not ${JSON.stringify(keys)}`);
  }
}

function isTag(json: unknown, kind: string): boolean {
  return isRecordObject(json) && hasKey(json, "$js") && json.$js === kind && Object.keys(json).length === 1;
}

export function decode(json: unknown): unknown {
  return decodeValue(json);
}

function decodeValue(json: unknown): unknown {
  if (json === null || typeof json === "string" || typeof json === "boolean" || typeof json === "number") return json;
  if (Array.isArray(json)) return decodeArray(json);
  if (!isRecordObject(json)) throw new WireFormatError(`not a JSON value: ${typeof json}`);
  if (hasKey(json, "$js")) return decodeTag(json);
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(json)) decodeProperty(out, key, json[key]);
  return out;
}

function isHiddenAccessorTag(json: unknown): boolean {
  return (
    isRecordObject(json) &&
    hasKey(json, "$js") &&
    json.$js === "accessor" &&
    Object.keys(json).length === 2 &&
    hasKey(json, "enumerable") &&
    json.enumerable === false
  );
}

function decodeProperty(target: object, key: string, json: unknown): void {
  if (isTag(json, "accessor")) {
    Object.defineProperty(target, key, { get: () => 1, enumerable: true, configurable: true });
    return;
  }
  if (isHiddenAccessorTag(json)) {
    Object.defineProperty(target, key, { get: () => 1, enumerable: false, configurable: true });
    return;
  }
  defineData(target, key, decodeValue(json));
}

function decodeEntries(json: Record<string, unknown>, what: string): [string, unknown][] {
  const entries = json.entries;
  if (!Array.isArray(entries)) throw new WireFormatError(`${what} entries are an array`);
  const out: [string, unknown][] = [];
  for (const entry of entries) {
    if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string") {
      throw new WireFormatError(`${what} entry is [key, value]`);
    }
    out.push([entry[0], entry[1]]);
  }
  return out;
}

function decodeArray(json: readonly unknown[]): unknown[] {
  const out: unknown[] = new Array<unknown>(json.length);
  for (let index = 0; index < json.length; index += 1) {
    const element = json[index];
    if (isTag(element, "hole")) continue;
    if (isTag(element, "accessor")) {
      Object.defineProperty(out, index, { get: () => 1, enumerable: true, configurable: true });
      continue;
    }
    defineData(out, String(index), decodeValue(element));
  }
  return out;
}

function decodeTag(json: Record<string, unknown>): unknown {
  const kind = json.$js;
  switch (kind) {
    case "-0":
      exactKeys(json, ["$js"]);
      return -0;
    case "NaN":
      exactKeys(json, ["$js"]);
      return Number.NaN;
    case "Infinity":
      exactKeys(json, ["$js"]);
      return Number.POSITIVE_INFINITY;
    case "-Infinity":
      exactKeys(json, ["$js"]);
      return Number.NEGATIVE_INFINITY;
    case "undefined":
      exactKeys(json, ["$js"]);
      return undefined;
    case "bigint": {
      exactKeys(json, ["$js", "text"]);
      const text = json.text;
      if (typeof text !== "string" || !/^-?\d+$/u.test(text)) throw new WireFormatError(`bad bigint text ${String(text)}`);
      return BigInt(text);
    }
    case "symbol": {
      if (!hasKey(json, "description")) {
        exactKeys(json, ["$js"]);
        return Symbol();
      }
      exactKeys(json, ["$js", "description"]);
      if (typeof json.description !== "string") throw new WireFormatError("a symbol description is a string");
      return Symbol(json.description);
    }
    case "function":
      exactKeys(json, ["$js"]);
      return function wireFunction() {
        return undefined;
      };
    case "object": {
      if (!hasKey(json, "entries")) exactKeys(json, ["$js", "tag"]);
      else exactKeys(json, ["$js", "tag", "entries"]);
      if (typeof json.tag !== "string") throw new WireFormatError("an object tag is a string");
      const instance = instanceForTag(json.tag);
      if (!hasKey(json, "entries")) return instance;
      const entries = decodeEntries(json, "an object");
      if (entries.length === 0) throw new WireFormatError("an object tag has entries only when it has at least one");
      for (const [key, value] of entries) {
        const existing = Object.getOwnPropertyDescriptor(instance, key);
        if (existing !== undefined && existing.configurable !== true) continue;
        decodeProperty(instance, key, value);
      }
      return instance;
    }
    case "record": {
      exactKeys(json, ["$js", "entries"]);
      const out: Record<string, unknown> = {};
      for (const [key, value] of decodeEntries(json, "a record")) decodeProperty(out, key, value);
      return out;
    }
    case "hole":
    case "accessor":
      throw new WireFormatError(`a ${String(kind)} tag stands for an array element or a property value only`);
    default:
      throw new WireFormatError(`unknown tag ${JSON.stringify(kind)}`);
  }
}
