// The engine off the main thread: the same typed methods, returning promises.
//
// A Monte Carlo request can run for seconds; on a page that is seconds of a
// frozen interface. The proxy writes each request here (the client's own
// refusals are rejected at once, before the worker is involved), sends the
// bytes to a worker running worker.ts, and reads the answer here. The worker
// is given the module this page already compiled and verified, so it fetches
// and hashes nothing. `terminate()` is how a long call is abandoned: it stops
// the worker and rejects every call in flight.
//
//   import MathEngineWorker from "@calibra-facil/math-engine/worker?worker";
//   const engine = await loadMathEngine();
//   const remote = createMathEngineWorker(engine, new MathEngineWorker());
//   const result = await remote.evaluateModel(model, { monteCarlo: { kind: "adaptive", significantDigits: 2, maxTrials: 1_000_000 } });

import type { ModuleRecord } from "./decode.ts";
import { finish, finishBatch, prepareBatch, prepareCall, preparedLines } from "./engine.ts";
import type { BatchOutcomes, EngineMethods, MathEngine, MathEngineIdentity, Outcome } from "./engine.ts";
import { MathEngineLoadError, MathEngineTrapError } from "./errors.ts";
import { compiledModuleOf } from "./load.ts";
import { ownMember } from "./own.ts";
import type { Operation } from "./protocol.ts";
import { sha256Text } from "./sha256.ts";
import type { FormulaCheckInput, FormulaCheckOptions, FormulaCheckResultFor, InfoResult, MathEngineRequest, OperationTypes } from "./types.ts";
import { joinRequests, splitResponses } from "./wasi.ts";
import type { WorkerRequest } from "./worker.ts";

/** The part of a `Worker` the proxy uses. */
export interface WorkerLike {
  postMessage(message: WorkerRequest, transfer: Transferable[]): void;
  addEventListener(type: "message", listener: (event: { readonly data: unknown }) => void): void;
  addEventListener(type: "error", listener: (event: unknown) => void): void;
  terminate(): void;
}

export interface MathEngineAsync extends EngineMethods<"async"> {
  readonly identity: MathEngineIdentity;
  info(): InfoResult;
  batch<const R extends readonly MathEngineRequest[]>(requests: R): Promise<BatchOutcomes<R>>;
  sha256(text: string): string;
  /** Stops the worker; every call in flight is rejected with a `MathEngineTrapError`. */
  terminate(): void;
}

interface Pending {
  readonly count: number;
  readonly resolve: (lines: string[]) => void;
  readonly reject: (error: Error) => void;
}

function isResponse(data: unknown): data is { id: number; ok: true; output: Uint8Array } | { id: number; ok: false; trap: string } {
  if (typeof data !== "object" || data === null || typeof ownMember(data, "id") !== "number") return false;
  const ok: unknown = ownMember(data, "ok");
  return (ok === true && ownMember(data, "output") instanceof Uint8Array) || (ok === false && typeof ownMember(data, "trap") === "string");
}

/** The engine's methods, run by `worker` on the module `engine` was loaded with. */
export function createMathEngineWorker(engine: MathEngine, worker: WorkerLike): MathEngineAsync {
  const module = compiledModuleOf(engine);
  if (module === undefined) throw new MathEngineLoadError("source", "this engine was not made by loadMathEngine: there is no compiled module to give a worker");
  const sha: ModuleRecord = { sha256: engine.identity.moduleSha256, verified: engine.identity.verified };
  const pending = new Map<number, Pending>();
  let nextId = 0;
  let stopped: Error | undefined;

  const failAll = (error: Error): void => {
    stopped ??= error;
    for (const entry of pending.values()) entry.reject(error);
    pending.clear();
  };

  worker.addEventListener("message", (event) => {
    const data = event.data;
    if (!isResponse(data)) return;
    const entry = pending.get(data.id);
    if (entry === undefined) return;
    pending.delete(data.id);
    if (!data.ok) {
      entry.reject(new MathEngineTrapError(data.trap));
      return;
    }
    try {
      entry.resolve(splitResponses(data.output, entry.count));
    } catch (error) {
      entry.reject(error instanceof Error ? error : new MathEngineTrapError(String(error)));
    }
  });
  worker.addEventListener("error", () => failAll(new MathEngineTrapError("the worker failed")));
  worker.postMessage({ type: "module", module }, []);

  const run = (lines: readonly Uint8Array[]): Promise<string[]> => {
    if (lines.length === 0) return Promise.resolve([]);
    if (stopped !== undefined) return Promise.reject(stopped);
    const id = nextId;
    nextId += 1;
    const input = joinRequests(lines);
    return new Promise<string[]>((resolve, reject) => {
      pending.set(id, { count: lines.length, resolve, reject });
      worker.postMessage({ type: "run", id, input }, [input.buffer]);
    });
  };

  const call = async <O extends Exclude<Operation, "info">>(op: O, input: unknown, options?: unknown): Promise<OperationTypes[O]["result"]> => {
    const prepared = prepareCall(op, input, options);
    const [line] = await run([prepared.line]);
    if (line === undefined) throw new MathEngineTrapError("the worker answered no line");
    return finish(op, line, sha, prepared.expect);
  };

  function checkFormula<const O extends FormulaCheckOptions | undefined = undefined>(input: FormulaCheckInput, options?: O): Promise<FormulaCheckResultFor<O>>;
  function checkFormula(input: FormulaCheckInput, options?: FormulaCheckOptions): Promise<OperationTypes["formula.check"]["result"]> {
    return call("formula.check", input, options);
  }

  function batch<const R extends readonly MathEngineRequest[]>(requests: R): Promise<BatchOutcomes<R>>;
  async function batch(requests: readonly MathEngineRequest[]): Promise<Outcome<OperationTypes[Operation]["result"]>[]> {
    const prepared = prepareBatch(requests);
    return finishBatch(prepared, await run(preparedLines(prepared)), sha);
  }

  return Object.freeze({
    identity: engine.identity,
    info: () => engine.info(),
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
    sha256: sha256Text,
    terminate: () => {
      worker.terminate();
      failAll(new MathEngineTrapError("the worker was terminated"));
    },
  } satisfies MathEngineAsync);
}
