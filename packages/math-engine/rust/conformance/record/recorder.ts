/**
 * What the wrappers call. For each public call a test makes: encode the request
 * before the call, let the real function run, replay the encoded request
 * through `dispatch` and keep what `dispatch` answers as the expectation. The
 * answer the test saw is only compared with it (same value, or same error code,
 * message and details) and a difference is reported, never hidden.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { isCalculationEngineError } from "../../../src/errors/errors.js";
import { isCompiledFormula } from "../../../src/formula/compiled.js";
import { wireEqual } from "../compare.js";
import { readsAccessor } from "../corpus.js";
import { dispatch, InvalidRequestError, type WireRequest, type WireResponse } from "../dispatch.js";
import { encode, hasLoneSurrogateEscape, isWellFormedString, UnencodableValueError } from "../tjson.js";

export interface EngineContext {
  readonly present: boolean;
  readonly wire: unknown;
  readonly unencodable: string | undefined;
  readonly key: string;
}

interface RecordedCase {
  readonly op: string;
  readonly engine?: unknown;
  readonly args: readonly unknown[];
  readonly expect: WireResponse;
}

interface Disagreement {
  readonly op: string;
  readonly kind: string;
  readonly request: string;
  readonly observed: string;
  readonly replayed: string;
}

interface NonEngineFailure {
  readonly op: string;
  readonly name: string;
  readonly message: string;
}

type Outcome = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly error: unknown };

export const MAX_CASE_BYTES = 100_000;

const state = {
  calls: 0,
  cases: [] as RecordedCase[],
  seen: new Set<string>(),
  duplicates: 0,
  skipped: new Map<string, number>(),
  nonEngine: [] as NonEngineFailure[],
  disagreements: [] as Disagreement[],
};

let active = false;

const compiledOrigin = new WeakMap<object, { readonly engineKey: string; readonly withAllowedVariables: boolean }>();

export function engineContext(present: boolean, argument: unknown, normalizedOptions: unknown): EngineContext {
  const key = JSON.stringify(normalizedOptions);
  if (!present) return { present, wire: undefined, unencodable: undefined, key };
  try {
    const wire = JSON.parse(JSON.stringify(encode(argument))) as unknown;
    return { present, wire, unencodable: hasLoneSurrogate(wire) ? "a string with a lone surrogate" : undefined, key };
  } catch (error) {
    if (error instanceof UnencodableValueError) return { present, wire: undefined, unencodable: error.message, key };
    throw error;
  }
}

export function noteCompiled(compiled: object, context: EngineContext, compileOptions: unknown): void {
  const withAllowedVariables =
    typeof compileOptions === "object" &&
    compileOptions !== null &&
    (compileOptions as { allowedVariables?: unknown }).allowedVariables !== undefined;
  compiledOrigin.set(compiled, { engineKey: context.key, withAllowedVariables });
}

function skip(reason: string): void {
  state.skipped.set(reason, (state.skipped.get(reason) ?? 0) + 1);
}

function clip(text: string, limit = 600): string {
  return text.length <= limit ? text : `${text.slice(0, limit)}... (${text.length} chars)`;
}

function containsCompiledFormula(value: unknown, seen: Set<object>, depth: number): boolean {
  if (typeof value !== "object" || value === null) return false;
  if (isCompiledFormula(value)) return true;
  if (depth > 64 || seen.has(value)) return false;
  seen.add(value);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  for (const key of Reflect.ownKeys(descriptors)) {
    const descriptor = descriptors[key as string];
    if (descriptor !== undefined && "value" in descriptor && containsCompiledFormula(descriptor.value, seen, depth + 1)) return true;
  }
  return false;
}

function replaceFormula(input: unknown, formulaText: string): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return undefined;
  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(input)) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (descriptor === undefined) continue;
    if ("get" in descriptor || "set" in descriptor) {
      Object.defineProperty(copy, key, descriptor);
    } else {
      Object.defineProperty(copy, key, {
        value: key === "formula" ? formulaText : descriptor.value,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }
  return copy;
}

function formulaTextFor(compiled: object, context: EngineContext | undefined): { readonly text: string } | { readonly skip: string } {
  const origin = compiledOrigin.get(compiled);
  if (origin === undefined || context === undefined) return { skip: "a CompiledFormula that no recorded engine compiled" };
  if (origin.engineKey !== context.key) return { skip: "a CompiledFormula compiled by an engine with other options" };
  if (origin.withAllowedVariables) return { skip: "a CompiledFormula compiled with allowedVariables" };
  return { text: (compiled as { formulaText: string }).formulaText };
}

function substituteCompiled(op: string, context: EngineContext | undefined, args: readonly unknown[]): { readonly args: readonly unknown[] } | { readonly skip: string } {
  let next = args;
  if (op === "engine.evaluateFormula" && isCompiledFormula(args[0])) {
    const found = formulaTextFor(args[0], context);
    if ("skip" in found) return found;
    next = [found.text, ...args.slice(1)];
  } else if (op === "engine.evaluateMeasurementModel") {
    const input = args[0];
    if (typeof input === "object" && input !== null && !Array.isArray(input)) {
      const descriptor = Object.getOwnPropertyDescriptor(input, "formula");
      if (descriptor !== undefined && "value" in descriptor && isCompiledFormula(descriptor.value)) {
        const found = formulaTextFor(descriptor.value, context);
        if ("skip" in found) return found;
        next = [replaceFormula(input, found.text), ...args.slice(1)];
      }
    }
  }
  if (containsCompiledFormula(next, new Set(), 0)) return { skip: "a CompiledFormula in a position the wire cannot carry" };
  return { args: next };
}

function hasLoneSurrogate(json: unknown): boolean {
  if (typeof json === "string") return !isWellFormedString(json);
  if (Array.isArray(json)) return json.some((item) => hasLoneSurrogate(item));
  if (typeof json === "object" && json !== null) {
    return Object.keys(json).some((key) => !isWellFormedString(key) || hasLoneSurrogate((json as Record<string, unknown>)[key]));
  }
  return false;
}

function prepare(op: string, context: EngineContext | undefined, args: readonly unknown[]): { readonly request: WireRequest; readonly text: string } | { readonly skip: string } {
  if (context?.unencodable !== undefined) return { skip: `unencodable engine options (${context.unencodable.replace(/\d+/gu, "N")})` };
  const substituted = substituteCompiled(op, context, args);
  if ("skip" in substituted) return substituted;
  try {
    const encodedArgs = substituted.args.map((arg) => encode(arg));
    const request: { op: string; engine?: unknown; args: unknown[] } = { op, args: encodedArgs };
    if (context !== undefined && context.present) request.engine = context.wire;
    if (hasLoneSurrogate(request)) return { skip: "a string with a lone surrogate" };
    if (readsAccessor(request)) return { skip: "an accessor property in a canonical JSON argument (the reference runs its getter)" };
    const text = JSON.stringify(request);
    return { request: JSON.parse(text) as WireRequest, text };
  } catch (error) {
    if (error instanceof UnencodableValueError) return { skip: `unencodable (${error.message.replace(/\d+/gu, "N")})` };
    throw error;
  }
}

function observedResponse(outcome: Outcome, project: ((value: unknown) => unknown) | undefined): WireResponse {
  if (outcome.ok) {
    return { ok: true, value: encode(project === undefined ? outcome.value : project(outcome.value)) };
  }
  const error = outcome.error;
  if (isCalculationEngineError(error)) {
    return {
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: encode(error.details) }),
      },
    };
  }
  return { ok: false, error: { name: error instanceof Error ? error.constructor.name : typeof error, message: error instanceof Error ? error.message : String(error) } };
}

function settle(op: string, request: WireRequest, text: string, outcome: Outcome, project: ((value: unknown) => unknown) | undefined): void {
  let replayed: WireResponse;
  try {
    replayed = dispatch(request);
  } catch (error) {
    if (!(error instanceof InvalidRequestError)) throw error;
    state.disagreements.push({ op, kind: `the replay was refused: ${error.message}`, request: clip(text), observed: "", replayed: "" });
    return;
  }
  let observed: WireResponse;
  try {
    observed = observedResponse(outcome, project);
  } catch (error) {
    state.disagreements.push({ op, kind: `the result cannot be encoded: ${String(error)}`, request: clip(text), observed: "", replayed: clip(JSON.stringify(replayed)) });
    return;
  }
  if (!wireEqual(observed, replayed)) {
    state.disagreements.push({
      op,
      kind: observed.ok === replayed.ok ? "same outcome, other content" : "other outcome",
      request: clip(text),
      observed: clip(JSON.stringify(observed)),
      replayed: clip(JSON.stringify(replayed)),
    });
  }
  if (!replayed.ok && replayed.error.code === undefined) {
    state.nonEngine.push({ op, name: String(replayed.error.name), message: replayed.error.message });
    skip("the reference threw something that is not a CalculationEngineError");
    return;
  }
  const hasEngine = Object.prototype.hasOwnProperty.call(request, "engine");
  const line: RecordedCase = {
    op,
    ...(hasEngine ? { engine: request.engine } : {}),
    args: request.args,
    expect: replayed,
  };
  const serialized = JSON.stringify(line);
  if (hasLoneSurrogateEscape(serialized)) {
    skip("a response with a lone surrogate (a divergence the wire cannot carry)");
    return;
  }
  if (serialized.length > MAX_CASE_BYTES) {
    skip(`larger than ${MAX_CASE_BYTES} bytes`);
    return;
  }
  const key = JSON.stringify([op, hasEngine, hasEngine ? request.engine : null, request.args]);
  if (state.seen.has(key)) {
    state.duplicates += 1;
    return;
  }
  state.seen.add(key);
  state.cases.push(line);
}

export function observe(
  op: string,
  context: EngineContext | undefined,
  args: readonly unknown[],
  run: () => unknown,
  project?: (value: unknown) => unknown,
): unknown {
  if (active) return run();
  active = true;
  try {
    state.calls += 1;
    const prepared = prepare(op, context, args);
    let outcome: Outcome;
    try {
      outcome = { ok: true, value: run() };
    } catch (error) {
      outcome = { ok: false, error };
    }
    if ("skip" in prepared) skip(prepared.skip);
    else settle(op, prepared.request, prepared.text, outcome, project);
    if (outcome.ok) return outcome.value;
    throw outcome.error;
  } finally {
    active = false;
  }
}

export function rawDirectory(): string {
  return process.env.CONFORMANCE_RAW_DIR ?? join(new URL(".", import.meta.url).pathname, ".raw");
}

export function flush(testPath: string | undefined): void {
  if (testPath === undefined) return;
  const directory = rawDirectory();
  mkdirSync(directory, { recursive: true });
  const name = basename(testPath).replace(/\.spec\.ts$/u, "");
  const payload = {
    file: name,
    calls: state.calls,
    duplicates: state.duplicates,
    skipped: Object.fromEntries([...state.skipped.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
    nonEngine: state.nonEngine,
    disagreements: state.disagreements,
    cases: state.cases,
  };
  writeFileSync(join(directory, `${name}.json`), JSON.stringify(payload));
}
