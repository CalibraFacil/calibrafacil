// The worker entry: runs the module off the main thread.
//
// It does one thing: it is given the compiled module once, and then request
// lines, which it runs in a fresh instance per message and answers with the
// output bytes. It writes no request and reads no response: the calling side
// (worker-proxy.ts) keeps the writing, the decoding and with them every type,
// so the worker needs no copy of the protocol and the data that crosses the
// thread boundary is bytes. Under Vite:
//
//   import MathEngineWorker from "@calibra-facil/math-engine/client/worker?worker";
//   const engine = await createMathEngineWorker(await loadMathEngine(), new MathEngineWorker());

import { MathEngineTrapError } from "./errors.ts";
import { ownMember } from "./own.ts";
import { runProgram } from "./wasi.ts";

/** What the calling side sends. */
export type WorkerRequest =
  | { readonly type: "module"; readonly module: WebAssembly.Module }
  | { readonly type: "run"; readonly id: number; readonly input: Uint8Array };

/** What the worker answers to a `run`. */
export type WorkerResponse =
  | { readonly id: number; readonly ok: true; readonly output: Uint8Array }
  | { readonly id: number; readonly ok: false; readonly trap: string };

/** The part of a worker's global scope this entry uses. */
export interface WorkerScope {
  addEventListener(type: "message", listener: (event: { readonly data: unknown }) => void): void;
  postMessage(message: WorkerResponse, transfer: Transferable[]): void;
}

function isRun(data: unknown): data is { type: "run"; id: number; input: Uint8Array } {
  return (
    typeof data === "object" &&
    data !== null &&
    ownMember(data, "type") === "run" &&
    typeof ownMember(data, "id") === "number" &&
    ownMember(data, "input") instanceof Uint8Array
  );
}

function isModuleMessage(data: unknown): data is { type: "module"; module: WebAssembly.Module } {
  return typeof data === "object" && data !== null && ownMember(data, "type") === "module" && ownMember(data, "module") instanceof WebAssembly.Module;
}

/** Serves the runs of `scope`'s messages. */
export function serveMathEngine(scope: WorkerScope): void {
  let module: WebAssembly.Module | undefined;
  scope.addEventListener("message", (event) => {
    const data = event.data;
    if (isModuleMessage(data)) {
      module = data.module;
      return;
    }
    if (!isRun(data)) return;
    if (module === undefined) {
      scope.postMessage({ id: data.id, ok: false, trap: "the worker was given no module" }, []);
      return;
    }
    try {
      const output = runProgram(module, data.input);
      scope.postMessage({ id: data.id, ok: true, output }, [output.buffer]);
    } catch (error) {
      const trap = error instanceof MathEngineTrapError ? error.message : `the worker failed: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`;
      scope.postMessage({ id: data.id, ok: false, trap }, []);
    }
  });
}

function isWorkerScope(value: unknown): value is WorkerScope {
  return typeof value === "object" && value !== null && typeof Reflect.get(value, "addEventListener") === "function" && typeof Reflect.get(value, "postMessage") === "function";
}

/**
 * Whether this module runs as a worker's own script, not imported on a page or a server: a worker's global scope
 * (browsers, Deno), or a Bun worker, which has no `WorkerGlobalScope` and says so with `Bun.isMainThread`.
 */
function inWorker(): boolean {
  const workerScope: unknown = Reflect.get(globalThis, "WorkerGlobalScope");
  if (typeof workerScope === "function" && globalThis instanceof workerScope) return true;
  const bun: unknown = Reflect.get(globalThis, "Bun");
  return typeof bun === "object" && bun !== null && Reflect.get(bun, "isMainThread") === false;
}

const scope: unknown = globalThis;
if (inWorker() && isWorkerScope(scope)) serveMathEngine(scope);
