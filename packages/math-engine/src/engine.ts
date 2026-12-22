// The engine object: one synchronous, typed method per operation, a batch,
// and a raw entry for tests.
//
// A call is: write the request (encode.ts; the client's own refusals are
// thrown here, before any instance exists), run it in a fresh instance of the
// compiled module (wasi.ts), read the response (decode.ts). A single call
// returns the typed result or throws the refusal as a `MathEngineError`; a
// batch runs every request through one instance and returns one outcome per
// request, never throwing for a request's own refusal. A trap, or a response
// that does not decode, is not a request's refusal: it is thrown, from a batch
// too.
//
// The steps are split (`prepare`, `finish`) so that the worker proxy
// (worker-proxy.ts) can run the module elsewhere and keep the writing and the
// reading, and with them every type, on the calling side.

import { decodeEnvelope, decodeResult } from "./decode.ts";
import { DEFAULT_EXPECTATION } from "./decode.ts";
import type { ModuleRecord, Path, ResponseExpectation } from "./decode.ts";
import { loneSurrogateIndex, readMember, writeRequest } from "./encode.ts";
import { clientError, MathEngineDecodeError, MathEngineError } from "./errors.ts";
import { isOperation } from "./protocol.ts";
import type { Operation } from "./protocol.ts";
import { sha256Text } from "./sha256.ts";
import type {
  FormulaCheckInput,
  FormulaCheckOptions,
  FormulaCheckResultFor,
  InfoResult,
  MathEngineRequest,
  OperationTypes,
  ResultOf,
} from "./types.ts";
import { joinRequests, runProgram, splitResponses } from "./wasi.ts";
import { isDecimalText } from "./decimal.ts";
import type { DecimalText } from "./decimal.ts";

/** The method of the engine object for each operation but `info`. */
export const METHODS = {
  checkFormula: "formula.check",
  evaluateFormula: "formula.evaluate",
  evaluateSteps: "formula.evaluateSteps",
  evaluateModel: "model.evaluate",
  evaluateJoint: "model.evaluateJoint",
  estimateModel: "model.estimate",
  fitCurve: "curve.fit",
  typeA: "uncertainty.typeA",
  typeB: "uncertainty.typeB",
  coverageFactor: "statistics.coverageFactor",
  studentTQuantile: "statistics.studentTQuantile",
  studentTCdf: "statistics.studentTCdf",
  normalQuantile: "statistics.normalQuantile",
  welchSatterthwaite: "statistics.welchSatterthwaite",
  dominantCoverageFactor: "statistics.dominantCoverageFactor",
} as const satisfies Readonly<Record<string, Exclude<Operation, "info">>>;

export type MethodName = keyof typeof METHODS;

type MethodOf<O extends Operation, Wrap> = OperationTypes[O]["options"] extends undefined
  ? (input: OperationTypes[O]["input"]) => Wrap extends "sync" ? OperationTypes[O]["result"] : Promise<OperationTypes[O]["result"]>
  : (
      input: OperationTypes[O]["input"],
      options?: OperationTypes[O]["options"],
    ) => Wrap extends "sync" ? OperationTypes[O]["result"] : Promise<OperationTypes[O]["result"]>;

/**
 * `checkFormula`: its result holds the tree unless the options say `tree: false` (`FormulaCheckResultFor`), so that the
 * default call still has `tree` in its type.
 */
export type CheckFormulaMethod<Wrap> = <const O extends FormulaCheckOptions | undefined = undefined>(
  input: FormulaCheckInput,
  options?: O,
) => Wrap extends "sync" ? FormulaCheckResultFor<O> : Promise<FormulaCheckResultFor<O>>;

/** The typed methods, synchronous (`"sync"`) or returning promises (`"async"`, the worker proxy). */
export type EngineMethods<Wrap extends "sync" | "async"> = {
  readonly [M in MethodName]: M extends "checkFormula" ? CheckFormulaMethod<Wrap> : MethodOf<(typeof METHODS)[M], Wrap>;
};

/** What one request of a batch came to. */
export type Outcome<R> = { readonly ok: true; readonly result: R } | { readonly ok: false; readonly error: MathEngineError };

/** One outcome per request of `R`, each typed by its request's operation. */
export type BatchOutcomes<R extends readonly MathEngineRequest[]> = {
  -readonly [K in keyof R]: R[K] extends MathEngineRequest ? Outcome<ResultOf<R[K]>> : never;
};

/** The answer to a raw request: the result's members as JSON gave them (the client does not read the operation), or the refusal. */
export type RawOutcome = { readonly ok: true; readonly result: Readonly<Record<string, unknown>> } | { readonly ok: false; readonly error: MathEngineError };

export interface MathEngineIdentity {
  /** The engine's version, as `info` reports it. */
  readonly engineVersion: string;
  /** The contract version of SPEC.md, as `info` reports it (`"1.0"`). */
  readonly contractVersion: string;
  /** The SHA-256 of the module: of the bytes that were compiled, or the one the caller vouched for with a compiled module. */
  readonly moduleSha256: string;
  /**
   * Whether this process computed `moduleSha256` from the bytes it compiled. False for a compiled `WebAssembly.Module`
   * source, whose digest is the one the caller stated. Every result repeats it as `build.moduleVerified`.
   */
  readonly verified: boolean;
}

export interface MathEngine extends EngineMethods<"sync"> {
  readonly identity: MathEngineIdentity;
  /** What the module reported when it was loaded (`info`): versions, operations, limits. */
  info(): InfoResult;
  /** Many requests through one instance; one outcome per request, in order. Throws only for a trap or a response that does not decode. */
  batch<const R extends readonly MathEngineRequest[]>(requests: R): BatchOutcomes<R>;
  /** Request text (or bytes) as it is, for tests that must send what no typed request can be (malformed JSON, invalid UTF-8). */
  raw(request: string | Uint8Array): RawOutcome;
  /** Many raw requests through one instance. */
  rawBatch(requests: readonly (string | Uint8Array)[]): RawOutcome[];
  /** The SHA-256 of the UTF-8 encoding of `text` (also exported on its own as `sha256Text`). */
  sha256(text: string): string;
}

/** Runs request lines (each without its line end) and returns one response line each. Synchronous here, remote in the worker proxy. */
export type Runner = (lines: readonly Uint8Array[]) => string[];

const encoder = new TextEncoder();

export interface Prepared {
  readonly op: unknown;
  readonly line: Uint8Array;
  /** What the response must hold beyond the operation's members (a `formula.check` without its tree). */
  readonly expect: ResponseExpectation;
}

/** Writes one request of a batch; the client's refusals are thrown as `MathEngineError`. */
export function prepare(request: unknown, path: Path): Prepared {
  if (typeof request !== "object" || request === null) {
    throw clientError("CLIENT_UNSUPPORTED_VALUE", "", { type: request === null ? "null" : typeof request });
  }
  const op = readMember(request, "op", path);
  const written = writeRequest(op, readMember(request, "input", path), readMember(request, "options", path));
  return { op, line: encoder.encode(written.text), expect: written.expect };
}

/** Writes one typed call. */
export function prepareCall(op: Operation, input: unknown, options: unknown): Prepared {
  const written = writeRequest(op, input, options);
  return { op, line: encoder.encode(written.text), expect: written.expect };
}

/** Reads the response to a request of operation `op`: the typed result, or the refusal thrown. */
export function finish<O extends Operation>(op: O, line: string, module: ModuleRecord, expect: ResponseExpectation = DEFAULT_EXPECTATION): OperationTypes[O]["result"] {
  const envelope = decodeEnvelope(line);
  if (!envelope.ok) throw new MathEngineError(envelope.error, envelope.error.message);
  return decodeResult(op, envelope.result, envelope.at, module, expect);
}

/** Reads the response to a request of a batch, whose `op` is whatever the caller wrote. */
export function finishOutcome(op: unknown, line: string, module: ModuleRecord, expect: ResponseExpectation = DEFAULT_EXPECTATION): Outcome<OperationTypes[Operation]["result"]> {
  const envelope = decodeEnvelope(line);
  if (!envelope.ok) return { ok: false, error: new MathEngineError(envelope.error, envelope.error.message) };
  if (typeof op !== "string" || !isOperation(op)) throw new MathEngineDecodeError("result", `the module accepted a request whose op is ${JSON.stringify(op)}`);
  return { ok: true, result: decodeResult(op, envelope.result, envelope.at, module, expect) };
}

function indexText(index: number): DecimalText {
  const text = String(index);
  if (!isDecimalText(text)) throw new RangeError(`${text} is not an index`);
  return text;
}

/** The bytes of a raw request, refused when they cannot be one line of the module's input. */
export function rawLine(request: string | Uint8Array): Uint8Array {
  if (typeof request === "string") {
    const surrogate = loneSurrogateIndex(request);
    if (surrogate >= 0) throw clientError("CLIENT_LONE_SURROGATE", "", { index: indexText(surrogate) });
    const lineFeed = request.indexOf("\n");
    if (lineFeed >= 0) throw clientError("CLIENT_LINE_BREAK", "", { index: indexText(lineFeed) });
    return encoder.encode(request);
  }
  const lineFeed = request.indexOf(0x0a);
  if (lineFeed >= 0) throw clientError("CLIENT_LINE_BREAK", "", { index: indexText(lineFeed) });
  return new Uint8Array(request);
}

export function rawOutcome(line: string): RawOutcome {
  const envelope = decodeEnvelope(line);
  return envelope.ok ? { ok: true, result: envelope.result } : { ok: false, error: new MathEngineError(envelope.error, envelope.error.message) };
}

function caught(error: unknown): MathEngineError {
  if (error instanceof MathEngineError) return error;
  throw error;
}

/** Prepares every request of a batch; a request the client refuses becomes its outcome, the others are run. */
export function prepareBatch(requests: readonly unknown[]): (Prepared | MathEngineError)[] {
  return requests.map((request, index) => {
    try {
      return prepare(request, { parent: undefined, key: index });
    } catch (error) {
      return caught(error);
    }
  });
}

export function finishBatch(prepared: readonly (Prepared | MathEngineError)[], responses: readonly string[], module: ModuleRecord): Outcome<OperationTypes[Operation]["result"]>[] {
  let next = 0;
  return prepared.map((entry) => {
    if (entry instanceof MathEngineError) return { ok: false, error: entry };
    const line = responses[next];
    next += 1;
    if (line === undefined) throw new MathEngineDecodeError("", "fewer responses than requests");
    return finishOutcome(entry.op, line, module, entry.expect);
  });
}

export function preparedLines(prepared: readonly (Prepared | MathEngineError)[]): Uint8Array[] {
  const lines: Uint8Array[] = [];
  for (const entry of prepared) if (!(entry instanceof MathEngineError)) lines.push(entry.line);
  return lines;
}

/** A runner over a compiled module: one fresh instance per call of the runner. */
export function moduleRunner(module: WebAssembly.Module): Runner {
  return (lines) => (lines.length === 0 ? [] : splitResponses(runProgram(module, joinRequests(lines)), lines.length));
}

function single(run: Runner, line: Uint8Array): string {
  const response = run([line])[0];
  if (response === undefined) throw new MathEngineDecodeError("", "no response");
  return response;
}

/** The engine over `run`. `info` is the module's answer read when it was loaded. */
export function createEngine(run: Runner, identity: MathEngineIdentity, info: InfoResult): MathEngine {
  const sha: ModuleRecord = { sha256: identity.moduleSha256, verified: identity.verified };
  const call = <O extends Exclude<Operation, "info">>(op: O, input: unknown, options?: unknown): OperationTypes[O]["result"] => {
    const prepared = prepareCall(op, input, options);
    return finish(op, single(run, prepared.line), sha, prepared.expect);
  };

  function checkFormula<const O extends FormulaCheckOptions | undefined = undefined>(input: FormulaCheckInput, options?: O): FormulaCheckResultFor<O>;
  function checkFormula(input: FormulaCheckInput, options?: FormulaCheckOptions): OperationTypes["formula.check"]["result"] {
    return call("formula.check", input, options);
  }

  function batch<const R extends readonly MathEngineRequest[]>(requests: R): BatchOutcomes<R>;
  function batch(requests: readonly MathEngineRequest[]): Outcome<OperationTypes[Operation]["result"]>[] {
    const prepared = prepareBatch(requests);
    return finishBatch(prepared, run(preparedLines(prepared)), sha);
  }

  const rawBatch = (requests: readonly (string | Uint8Array)[]): RawOutcome[] => {
    const prepared = requests.map((request): Uint8Array | MathEngineError => {
      try {
        return rawLine(request);
      } catch (error) {
        return caught(error);
      }
    });
    const lines = prepared.filter((entry): entry is Uint8Array => entry instanceof Uint8Array);
    const responses = run(lines);
    let next = 0;
    return prepared.map((entry) => {
      if (entry instanceof MathEngineError) return { ok: false, error: entry };
      const line = responses[next];
      next += 1;
      if (line === undefined) throw new MathEngineDecodeError("", "fewer responses than requests");
      return rawOutcome(line);
    });
  };

  return Object.freeze({
    identity,
    info: () => info,
    checkFormula,
    evaluateFormula: (input, options) => call("formula.evaluate", input, options),
    evaluateSteps: (input, options) => call("formula.evaluateSteps", input, options),
    evaluateModel: (input, options) => call("model.evaluate", input, options),
    evaluateJoint: (input, options) => call("model.evaluateJoint", input, options),
    estimateModel: (input, options) => call("model.estimate", input, options),
    fitCurve: (input) => call("curve.fit", input),
    typeA: (input) => call("uncertainty.typeA", input),
    typeB: (input) => call("uncertainty.typeB", input),
    coverageFactor: (input) => call("statistics.coverageFactor", input),
    studentTQuantile: (input) => call("statistics.studentTQuantile", input),
    studentTCdf: (input) => call("statistics.studentTCdf", input),
    normalQuantile: (input) => call("statistics.normalQuantile", input),
    welchSatterthwaite: (input) => call("statistics.welchSatterthwaite", input),
    dominantCoverageFactor: (input) => call("statistics.dominantCoverageFactor", input),
    batch,
    raw: (request) => {
      const [outcome] = rawBatch([request]);
      if (outcome === undefined) throw new MathEngineDecodeError("", "no response");
      return outcome;
    },
    rawBatch,
    sha256: sha256Text,
  } satisfies MathEngine);
}
