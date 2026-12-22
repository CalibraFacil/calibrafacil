// The request writer: a typed request becomes one line of JSON text.
//
// The writer is generic: it writes what it is given, member by member, in the
// caller's order, and the engine validates the schema (one validator, with its
// own codes and paths; the client does not keep a second copy of the rules).
// What the writer refuses itself is what the engine could never see, because
// it changes or disappears on the way to JSON text, each with the path of the
// field in the request's own path syntax:
//
//   - a number that is not finite (JSON has no text for it);
//   - a string or member name with a lone surrogate (UTF-8 cannot carry it);
//   - `undefined` in an array, a function, a symbol, or an object that is not
//     a plain object or an array (a Date, a Map, a class instance);
//   - a request that holds itself, or nests deeper than the writer walks;
//   - a member that cannot be read (a getter or a proxy that throws);
//   - a number (or bigint) as a quantity's metadata value in `model.evaluate`
//     (`CLIENT_METADATA_NUMBER`): metadata is text, booleans or null (PROTOCOL
//     4.1), and the engine would refuse it at the same path.
//
// A member whose value is `undefined` is left out, as JSON.stringify does: in
// JavaScript an absent optional member and an undefined one are one thing.
// Only own members are ever read: an object's own enumerable string-keyed
// members, an array's own elements, a batch entry's own `op`, `input` and
// `options`; so a polluted prototype adds nothing, and a hole in an array
// (which would otherwise read through to `Array.prototype`) is refused as
// `CLIENT_UNSUPPORTED_VALUE` with `type: "hole"`. A finite number is written as its shortest
// round-trip text (`-0` as `0`), a bigint as its digits: the engine reads
// both as the decimal written.

import { describeType } from "./decimal.ts";
import type { DecimalText } from "./decimal.ts";
import { clientError } from "./errors.ts";
import { DEFAULT_EXPECTATION, pathText } from "./decode.ts";
import type { Path, ResponseExpectation } from "./decode.ts";
import { hasOwnMember, ownMember } from "./own.ts";
import { CLIENT_MAX_DEPTH } from "./protocol.ts";

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** The UTF-16 index of the first lone surrogate of `text`, or -1. */
export function loneSurrogateIndex(text: string): number {
  const match = LONE_SURROGATE.exec(text);
  return match === null ? -1 : match.index;
}

function child(parent: Path, key: string | number): Path {
  return { parent, key };
}

function checkString(text: string, path: Path): void {
  const index = loneSurrogateIndex(text);
  if (index >= 0) throw clientError("CLIENT_LONE_SURROGATE", pathText(path), { index: indexText(index) });
}

function isIndexText(text: string): text is DecimalText {
  return /^(0|[1-9][0-9]*)$/.test(text);
}

function indexText(index: number): DecimalText {
  const text = String(index);
  if (!isIndexText(text)) throw new RangeError(`${text} is not an index`);
  return text;
}

/** The own member `key` of `target` (never an inherited one); `present` is false when `target` has no such own member. */
function read(target: object, key: string, path: Path): { present: boolean; value: unknown } {
  try {
    if (!hasOwnMember(target, key)) return { present: false, value: undefined };
    return { present: true, value: ownMember(target, key) };
  } catch (error) {
    throw clientError("CLIENT_UNREADABLE", pathText(child(path, key)), {}, error);
  }
}

function ownKeys(target: object, path: Path): string[] {
  try {
    return Object.keys(target);
  } catch (error) {
    throw clientError("CLIENT_UNREADABLE", pathText(path), {}, error);
  }
}

/** Whether `path` is `input.quantities.<symbol>.metadata.<name>`: a metadata value of a quantity. */
function isMetadataValuePath(path: Path): boolean {
  const metadata = path?.parent;
  const quantity = metadata?.parent;
  const quantities = quantity?.parent;
  const input = quantities?.parent;
  return metadata?.key === "metadata" && quantities?.key === "quantities" && input?.key === "input" && input.parent === undefined;
}

/** Whether `path` is `options.tree`. */
function isTreeOptionPath(path: Path): boolean {
  return path?.key === "tree" && path.parent?.key === "options" && path.parent.parent === undefined;
}

class Writer {
  private readonly parts: string[] = [];
  private readonly ancestors = new Set<object>();
  /** The value written at `options.tree`, if any (`formula.check`). */
  treeOption: unknown = undefined;

  private readonly isModel: boolean;

  constructor(isModel: boolean) {
    this.isModel = isModel;
  }

  text(): string {
    return this.parts.join("");
  }

  raw(part: string): void {
    this.parts.push(part);
  }

  value(value: unknown, path: Path, depth: number): void {
    switch (typeof value) {
      case "string":
        checkString(value, path);
        this.parts.push(JSON.stringify(value));
        return;
      case "number":
        if (this.isModel && isMetadataValuePath(path)) throw clientError("CLIENT_METADATA_NUMBER", pathText(path), {});
        if (Number.isNaN(value)) throw clientError("CLIENT_NOT_FINITE", pathText(path), { value: "NaN" });
        if (!Number.isFinite(value)) throw clientError("CLIENT_NOT_FINITE", pathText(path), { value: value > 0 ? "Infinity" : "-Infinity" });
        this.parts.push(String(value));
        return;
      case "bigint":
        if (this.isModel && isMetadataValuePath(path)) throw clientError("CLIENT_METADATA_NUMBER", pathText(path), {});
        this.parts.push(value.toString());
        return;
      case "boolean":
        this.parts.push(value ? "true" : "false");
        return;
      case "object":
        if (value === null) {
          this.parts.push("null");
          return;
        }
        this.container(value, path, depth);
        return;
      default:
        throw clientError("CLIENT_UNSUPPORTED_VALUE", pathText(path), { type: typeof value });
    }
  }

  private container(value: object, path: Path, depth: number): void {
    if (depth >= CLIENT_MAX_DEPTH) throw clientError("CLIENT_NESTING_TOO_DEEP", pathText(path), { maximum: indexText(CLIENT_MAX_DEPTH) });
    if (this.ancestors.has(value)) throw clientError("CLIENT_CYCLE", pathText(path), {});
    this.ancestors.add(value);
    if (Array.isArray(value)) this.array(value, path, depth);
    else {
      const prototype: unknown = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null) throw clientError("CLIENT_UNSUPPORTED_VALUE", pathText(path), { type: describeType(value) });
      this.object(value, path, depth);
    }
    this.ancestors.delete(value);
  }

  private array(value: readonly unknown[], path: Path, depth: number): void {
    this.parts.push("[");
    const length = value.length;
    for (let index = 0; index < length; index += 1) {
      const itemPath = child(path, index);
      const { present, value: item } = read(value, String(index), path);
      if (!present) throw clientError("CLIENT_UNSUPPORTED_VALUE", pathText(itemPath), { type: "hole" });
      if (item === undefined) throw clientError("CLIENT_UNSUPPORTED_VALUE", pathText(itemPath), { type: "undefined" });
      if (index > 0) this.parts.push(",");
      this.value(item, itemPath, depth + 1);
    }
    this.parts.push("]");
  }

  private object(value: object, path: Path, depth: number): void {
    this.parts.push("{");
    let first = true;
    for (const key of ownKeys(value, path)) {
      const memberPath = child(path, key);
      const { value: member } = read(value, key, path);
      if (member === undefined) continue;
      checkString(key, memberPath);
      if (isTreeOptionPath(memberPath)) this.treeOption = member;
      if (!first) this.parts.push(",");
      first = false;
      this.parts.push(JSON.stringify(key), ":");
      this.value(member, memberPath, depth + 1);
    }
    this.parts.push("}");
  }
}

/** A request line, and what its response must hold. */
export interface WrittenRequest {
  readonly text: string;
  readonly expect: ResponseExpectation;
}

/**
 * The request line for `op`: `{"op":…,"input":…,"options":…}`, `input` and `options` left out when undefined. The
 * order is fixed (the tag first, which the engine reads in one pass; then the input, then the options), so that the
 * engine's "first error in document order" is the same for every caller.
 */
export function writeRequest(op: unknown, input: unknown, options: unknown): WrittenRequest {
  const writer = new Writer(op === "model.evaluate" || op === "model.evaluateJoint" || op === "model.estimate" || op === "curve.fit");
  const members: [string, unknown][] = [
    ["op", op],
    ["input", input],
    ["options", options],
  ];
  let first = true;
  writer.raw("{");
  for (const [name, value] of members) {
    if (value === undefined) continue;
    writer.raw(`${first ? "" : ","}"${name}":`);
    first = false;
    writer.value(value, child(undefined, name), 1);
  }
  writer.raw("}");
  return { text: writer.text(), expect: writer.treeOption === false ? { tree: false } : DEFAULT_EXPECTATION };
}

/** Reads a member of an untyped request (`op`, `input`, `options` of a batch entry) the way the writer reads members. */
export function readMember(target: object, key: string, path: Path): unknown {
  return read(target, key, path).value;
}
