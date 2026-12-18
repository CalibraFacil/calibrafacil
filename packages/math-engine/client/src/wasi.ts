// Running the module: a WASI command, one fresh instance per call or batch.
//
// Forked from rust/js/engine.ts, the loader of the old module, which stays as
// it is for the old module's own tests and goes with it. The transport is the
// same; what that loader did beyond it (an `info` check pinned to the old
// wire's `protocol: 1`, string-only requests) belongs to the old protocol.
//
// The module (rust/crates/module) is a program that reads requests, one per
// line, from standard input and writes one response line each to standard
// output. `runProgram` gives a fresh `WebAssembly.Instance` the five functions
// it imports and nothing else:
//
//   - `fd_read` on descriptor 0 delivers the input bytes;
//   - `fd_write` on descriptor 1 collects the output; any other descriptor is
//     closed (`EBADF`);
//   - `environ_sizes_get` and `environ_get` describe an empty environment;
//   - `proc_exit` unwinds out of the instance.
//
// The instance is thrown away afterwards: nothing survives from one call to
// the next (no allocator state, no memory grown by an earlier request, no
// stale work budget after a trap). A trap, a host stack overflow inside the
// module or a non-zero exit is a `MathEngineTrapError`: nothing the instance
// wrote is a result.

import { MathEngineLoadError, MathEngineTrapError } from "./errors.ts";

export const WASI = "wasi_snapshot_preview1";
export const IMPORTED: readonly string[] = ["environ_get", "environ_sizes_get", "fd_read", "fd_write", "proc_exit"];
export const EXPORTED: readonly string[] = ["__main_void", "_start", "memory"];

const ERRNO_SUCCESS = 0;
const ERRNO_BADF = 8;

/** Thrown by `proc_exit` to unwind out of the module. */
class Exit {
  readonly code: number;

  constructor(code: number) {
    this.code = code;
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/** Refuses a module that imports anything beyond the five WASI functions or exports anything beyond `memory`, `_start` and `__main_void`. */
export function checkInterface(module: WebAssembly.Module): void {
  for (const entry of WebAssembly.Module.imports(module)) {
    if (entry.module !== WASI || entry.kind !== "function" || !IMPORTED.includes(entry.name)) {
      throw new MathEngineLoadError(`the module imports ${entry.module}.${entry.name} (${entry.kind}): it is not the engine, which imports only ${IMPORTED.join(", ")}`);
    }
  }
  const exported = WebAssembly.Module.exports(module);
  for (const entry of exported) {
    if (!EXPORTED.includes(entry.name)) throw new MathEngineLoadError(`the module exports ${entry.name}: it is not the engine, which exports only ${EXPORTED.join(", ")}`);
  }
  for (const needed of ["_start", "memory"]) {
    if (!exported.some((entry) => entry.name === needed)) throw new MathEngineLoadError(`the module exports no ${needed}`);
  }
}

/** Hooks for tests: short reads and writes, and a look at the instance's memory before and after the run. */
export interface ProgramOptions {
  readonly maxBytesPerRead?: number;
  readonly maxBytesPerWrite?: number;
  readonly observe?: (memory: WebAssembly.Memory, phase: "before-start" | "after-run") => void;
}

/** Runs `_start` of a fresh instance of `module` with `input` as standard input; returns what it wrote to standard output. */
export function runProgram(module: WebAssembly.Module, input: Uint8Array, options: ProgramOptions = {}): Uint8Array {
  const maxBytesPerRead = options.maxBytesPerRead ?? Number.POSITIVE_INFINITY;
  const maxBytesPerWrite = options.maxBytesPerWrite ?? Number.POSITIVE_INFINITY;
  let memory: WebAssembly.Memory | undefined;
  let offset = 0;
  const chunks: Uint8Array[] = [];
  let written = 0;

  const linear = (): WebAssembly.Memory => {
    if (memory === undefined) throw new MathEngineTrapError("the module called the host before it had a memory");
    return memory;
  };

  const wasi = {
    environ_sizes_get(countPointer: number, sizePointer: number): number {
      const view = new DataView(linear().buffer);
      view.setUint32(countPointer, 0, true);
      view.setUint32(sizePointer, 0, true);
      return ERRNO_SUCCESS;
    },
    environ_get(): number {
      return ERRNO_SUCCESS;
    },
    fd_read(fd: number, iovecs: number, iovecCount: number, readPointer: number): number {
      if (fd !== 0) return ERRNO_BADF;
      const buffer = linear().buffer;
      const view = new DataView(buffer);
      const bytes = new Uint8Array(buffer);
      let total = 0;
      for (let index = 0; index < iovecCount && offset < input.length && total < maxBytesPerRead; index += 1) {
        const pointer = view.getUint32(iovecs + index * 8, true);
        const length = view.getUint32(iovecs + index * 8 + 4, true);
        const count = Math.min(length, input.length - offset, maxBytesPerRead - total);
        if (count === 0) continue;
        bytes.set(input.subarray(offset, offset + count), pointer);
        offset += count;
        total += count;
      }
      view.setUint32(readPointer, total, true);
      return ERRNO_SUCCESS;
    },
    fd_write(fd: number, iovecs: number, iovecCount: number, writtenPointer: number): number {
      if (fd !== 1) return ERRNO_BADF;
      const buffer = linear().buffer;
      const view = new DataView(buffer);
      const bytes = new Uint8Array(buffer);
      let total = 0;
      for (let index = 0; index < iovecCount && total < maxBytesPerWrite; index += 1) {
        const pointer = view.getUint32(iovecs + index * 8, true);
        const length = view.getUint32(iovecs + index * 8 + 4, true);
        const count = Math.min(length, maxBytesPerWrite - total);
        if (count === 0) continue;
        chunks.push(bytes.slice(pointer, pointer + count));
        total += count;
      }
      written += total;
      view.setUint32(writtenPointer, total, true);
      return ERRNO_SUCCESS;
    },
    proc_exit(code: number): never {
      throw new Exit(code);
    },
  };

  try {
    const instance = new WebAssembly.Instance(module, { [WASI]: wasi });
    const exported = instance.exports.memory;
    if (!(exported instanceof WebAssembly.Memory)) throw new MathEngineLoadError("the module exports no memory");
    memory = exported;
    const start = Reflect.get(instance.exports, "_start");
    if (typeof start !== "function") throw new MathEngineLoadError("the module exports no _start");
    options.observe?.(exported, "before-start");
    start();
  } catch (error) {
    if (error instanceof Exit) {
      if (error.code !== 0) throw new MathEngineTrapError(`the module exited with code ${error.code}`);
    } else if (error instanceof WebAssembly.RuntimeError || error instanceof RangeError) {
      throw new MathEngineTrapError(`the module trapped: ${describe(error)}`, { cause: error });
    } else throw error;
  } finally {
    if (memory !== undefined) options.observe?.(memory, "after-run");
  }

  const only = chunks[0];
  if (chunks.length === 1 && only !== undefined) return only;
  const output = new Uint8Array(written);
  let at = 0;
  for (const chunk of chunks) {
    output.set(chunk, at);
    at += chunk.length;
  }
  return output;
}

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** The `count` response lines of `output`, which must be strict UTF-8, each line ending in a line feed. */
export function splitResponses(output: Uint8Array, count: number): string[] {
  let text: string;
  try {
    text = decoder.decode(output);
  } catch (error) {
    throw new MathEngineTrapError("the module's output is not UTF-8", { cause: error });
  }
  if (count === 0) {
    if (text !== "") throw new MathEngineTrapError(`the module answered ${output.length} bytes to no request`);
    return [];
  }
  if (!text.endsWith("\n")) throw new MathEngineTrapError(`the module's output does not end with a line end (${output.length} bytes)`);
  const lines = text.slice(0, -1).split("\n");
  if (lines.length !== count) throw new MathEngineTrapError(`the module answered ${lines.length} lines to ${count} requests`);
  return lines;
}

/** The request lines joined into the module's standard input: each followed by a line feed. */
export function joinRequests(lines: readonly Uint8Array[]): Uint8Array {
  let size = 0;
  for (const line of lines) size += line.length + 1;
  const input = new Uint8Array(size);
  let at = 0;
  for (const line of lines) {
    input.set(line, at);
    at += line.length;
    input[at] = 0x0a;
    at += 1;
  }
  return input;
}
