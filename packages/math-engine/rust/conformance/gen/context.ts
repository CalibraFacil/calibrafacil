/**
 * What an area generator works with: a seeded generator, the scale, and `add`,
 * which answers a request through `dispatch` (the expectation of a generated case
 * is never written by hand) and keeps it under a file name.
 */

import { formatCase, padIndex, readsAccessor, requestKey } from "../corpus.js";
import { dispatch, type WireRequest, type WireResponse } from "../dispatch.js";
import { hasLoneSurrogateEscape, isWellFormedString } from "../tjson.js";
import { Rng } from "../rng.js";

export interface Defect {
  readonly area: string;
  readonly file: string;
  readonly op: string;
  readonly name: string;
  readonly message: string;
  readonly request: string;
}

export interface AddOptions {
  readonly maxBytes?: number;
}

export interface FillOptions extends AddOptions {
  /** Fraction of the cases that should be answered with a value; the rest are errors. */
  readonly okShare?: number;
  readonly maxAttempts?: number;
}

function isWellFormedJson(value: unknown): boolean {
  if (typeof value === "string") return isWellFormedString(value);
  if (Array.isArray(value)) return value.every((item) => isWellFormedJson(item));
  if (typeof value === "object" && value !== null) {
    return Object.keys(value).every((key) => isWellFormedString(key) && isWellFormedJson((value as Record<string, unknown>)[key]));
  }
  return true;
}

/** A request must be what `JSON.parse` of its text gives: no NaN, no -0, no undefined hidden in a number slot. */
function assertPlainWire(value: unknown, path: string): void {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Object.is(value, -0)) throw new Error(`generator bug: ${String(value)} written as a JSON number at ${path}`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertPlainWire(item, `${path}[${index}]`));
    return;
  }
  if (typeof value === "object") {
    for (const key of Object.keys(value)) assertPlainWire((value as Record<string, unknown>)[key], `${path}.${key}`);
    return;
  }
  throw new Error(`generator bug: a ${typeof value} at ${path}`);
}

export class AreaContext {
  readonly rng: Rng;
  readonly defects: Defect[] = [];
  /** Cases dropped because their recorded response holds a lone surrogate: the reference slices a string inside a surrogate pair, or reports half an emoji as a token. */
  surrogateDrops = 0;
  private readonly files = new Map<string, { request: WireRequest; response: WireResponse }[]>();
  private readonly seen = new Set<string>();

  constructor(
    readonly area: string,
    readonly scale: number,
  ) {
    this.rng = new Rng(`calibra-conformance/${area}/1`);
  }

  /** A count scaled by `--scale`, at least 1. */
  n(base: number): number {
    return Math.max(1, Math.round(base * this.scale));
  }

  have(file: string): number {
    return this.files.get(file)?.length ?? 0;
  }

  fileNames(): string[] {
    return [...this.files.keys()].sort();
  }

  /** The answer of the reference, without keeping the case. */
  probe(request: WireRequest): WireResponse {
    return dispatch(JSON.parse(JSON.stringify(request)) as WireRequest);
  }

  /** Keeps the case under `file` unless it is a duplicate, a defect of the reference or too large. Returns its response when kept. */
  add(file: string, request: WireRequest, options: AddOptions = {}): WireResponse | undefined {
    assertPlainWire(request.args, "args");
    if (Object.prototype.hasOwnProperty.call(request, "engine")) assertPlainWire(request.engine, "engine");
    if (!isWellFormedJson(request.args) || !isWellFormedJson(request.engine)) throw new Error("generator bug: a lone surrogate in a request");
    if (readsAccessor(request)) throw new Error(`generator bug: an accessor in an argument of ${request.op}, whose reference runs the getter`);
    const key = requestKey(request);
    if (this.seen.has(key)) return undefined;
    const response = this.probe(request);
    if (!response.ok && response.error.code === undefined) {
      this.defects.push({
        area: this.area,
        file,
        op: request.op,
        name: String(response.error.name),
        message: response.error.message,
        request: JSON.stringify(request).slice(0, 300),
      });
      this.seen.add(key);
      return undefined;
    }
    const line = formatCase("x", request, response);
    if (hasLoneSurrogateEscape(line)) {
      this.surrogateDrops += 1;
      this.seen.add(key);
      return undefined;
    }
    if (line.length > (options.maxBytes ?? 100_000)) return undefined;
    this.seen.add(key);
    let list = this.files.get(file);
    if (list === undefined) {
      list = [];
      this.files.set(file, list);
    }
    list.push({ request, response });
    return response;
  }

  /** Keeps the requests `make` produces until `file` holds `target` cases. */
  fill(file: string, target: number, make: () => WireRequest | null, options: FillOptions = {}): void {
    const okShare = options.okShare;
    const wantOk = okShare === undefined ? Number.POSITIVE_INFINITY : Math.ceil(target * okShare);
    const wantErr = okShare === undefined ? Number.POSITIVE_INFINITY : target - wantOk;
    let ok = 0;
    let err = 0;
    const startingCount = this.have(file);
    const attempts = options.maxAttempts ?? target * 40;
    for (let attempt = 0; attempt < attempts && this.have(file) - startingCount < target; attempt += 1) {
      const request = make();
      if (request === null) continue;
      if (okShare !== undefined) {
        const response = this.probe(request);
        if (response.ok ? ok >= wantOk : err >= wantErr) continue;
      }
      const response = this.add(file, request, options);
      if (response === undefined) continue;
      if (response.ok) ok += 1;
      else err += 1;
    }
  }

  lines(): Map<string, string[]> {
    const out = new Map<string, string[]>();
    for (const file of this.fileNames()) {
      const list = this.files.get(file) ?? [];
      out.set(
        file,
        list.map((entry, index) => formatCase(`${this.area}/${file}/${padIndex(index)}`, entry.request, entry.response)),
      );
    }
    return out;
  }
}

export interface Area {
  readonly name: string;
  run(context: AreaContext): void;
}

export function request(op: string, args: readonly unknown[], engine?: unknown): WireRequest {
  return engine === undefined ? { op, args } : { op, engine, args };
}
