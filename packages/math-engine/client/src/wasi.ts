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
      throw new MathEngineLoadError("protocol", `the module imports ${entry.module}.${entry.name} (${entry.kind}): it is not the engine, which imports only ${IMPORTED.join(", ")}`);
    }
  }
  const exported = WebAssembly.Module.exports(module);
  for (const entry of exported) {
    if (!EXPORTED.includes(entry.name)) throw new MathEngineLoadError("protocol", `the module exports ${entry.name}: it is not the engine, which exports only ${EXPORTED.join(", ")}`);
  }
  for (const needed of ["_start", "memory"]) {
    if (!exported.some((entry) => entry.name === needed)) throw new MathEngineLoadError("protocol", `the module exports no ${needed}`);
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

  /**
   * The module's memory, after checking that the `length` bytes at `pointer` lie inside it. A pointer or a length
   * arrives as an i32, which JavaScript sees signed: both are read as unsigned 32-bit numbers, and a region that does
   * not fit is a trap, never clamped (`slice`) or counted from the end.
   */
  const region = (pointer: number, length: number, what: string): ArrayBuffer => {
    const buffer = linear().buffer;
    const start = pointer >>> 0;
    const size = length >>> 0;
    if (start + size > buffer.byteLength) {
      throw new MathEngineTrapError(`the module passed ${what} at ${start}, ${size} bytes, outside its ${buffer.byteLength} bytes of memory`);
    }
    return buffer;
  };

  const store = (pointer: number, value: number, what: string): void => {
    new DataView(region(pointer, 4, what)).setUint32(pointer >>> 0, value >>> 0, true);
  };

  /** The iovecs of a call, each checked: `[pointer, length]` of every buffer, read from a checked array. */
  const iovecList = (iovecs: number, count: number): [number, number][] => {
    const entries = count >>> 0;
    if (entries > 1024) throw new MathEngineTrapError(`the module passed ${entries} iovecs`);
    const view = new DataView(region(iovecs, entries * 8, "an iovec array"));
    const list: [number, number][] = [];
    for (let index = 0; index < entries; index += 1) {
      const pointer = view.getUint32((iovecs >>> 0) + index * 8, true);
      const length = view.getUint32((iovecs >>> 0) + index * 8 + 4, true);
      region(pointer, length, "an iovec buffer");
      list.push([pointer, length]);
    }
    return list;
  };

  const wasi = {
    environ_sizes_get(countPointer: number, sizePointer: number): number {
      store(countPointer, 0, "the environment count");
      store(sizePointer, 0, "the environment size");
      return ERRNO_SUCCESS;
    },
    environ_get(): number {
      return ERRNO_SUCCESS;
    },
    fd_read(fd: number, iovecs: number, iovecCount: number, readPointer: number): number {
      if (fd !== 0) return ERRNO_BADF;
      const list = iovecList(iovecs, iovecCount);
      region(readPointer, 4, "the count of bytes read");
      const bytes = new Uint8Array(linear().buffer);
      let total = 0;
      for (const [pointer, length] of list) {
        if (offset >= input.length || total >= maxBytesPerRead) break;
        const count = Math.min(length, input.length - offset, maxBytesPerRead - total);
        if (count === 0) continue;
        bytes.set(input.subarray(offset, offset + count), pointer);
        offset += count;
        total += count;
      }
      store(readPointer, total, "the count of bytes read");
      return ERRNO_SUCCESS;
    },
    fd_write(fd: number, iovecs: number, iovecCount: number, writtenPointer: number): number {
      if (fd !== 1) return ERRNO_BADF;
      const list = iovecList(iovecs, iovecCount);
      region(writtenPointer, 4, "the count of bytes written");
      const bytes = new Uint8Array(linear().buffer);
      let total = 0;
      for (const [pointer, length] of list) {
        if (total >= maxBytesPerWrite) break;
        const count = Math.min(length, maxBytesPerWrite - total);
        if (count === 0) continue;
        chunks.push(bytes.slice(pointer, pointer + count));
        total += count;
      }
      written += total;
      store(writtenPointer, total, "the count of bytes written");
      return ERRNO_SUCCESS;
    },
    proc_exit(code: number): never {
      throw new Exit(code);
    },
  };

  try {
    const instance = new WebAssembly.Instance(module, { [WASI]: wasi });
    const exported = instance.exports.memory;
    if (!(exported instanceof WebAssembly.Memory)) throw new MathEngineLoadError("protocol", "the module exports no memory");
    memory = exported;
    const start = Reflect.get(instance.exports, "_start");
    if (typeof start !== "function") throw new MathEngineLoadError("protocol", "the module exports no _start");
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
