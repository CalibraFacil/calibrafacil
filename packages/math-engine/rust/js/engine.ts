// The loader of the engine's WebAssembly module: the same file runs unmodified
// in Node, Bun, Deno and a browser. It uses `WebAssembly`, `TextEncoder` and
// `TextDecoder` and nothing else (rust/js/tsconfig.json type-checks it against
// the WebWorker library alone, with no DOM and no Node types).
//
//   const engine = instantiate(bytes);              // bytes: Uint8Array of the .wasm
//   const response = engine.call(requestText);      // JSON text in, JSON text out
//   const responses = engine.callMany(requestTexts) // one instance for the batch
//
// The module is a WASI command (rust/crates/module): a program that reads
// requests, one per line, from standard input and writes one response line each
// to standard output. This file runs it the only way that program needs to be
// run:
//
//   - `instantiate` compiles the module once. Given bytes, it copies them (so
//     the caller cannot change them between the check and the compile), checks
//     their SHA-256 against the digest the build pinned (digest.generated.ts),
//     so the module that runs is the one that was built and not one that merely
//     loads, and compiles the copy;
//   - every `call` and every `callMany` makes a fresh `WebAssembly.Instance`, runs
//     its `_start` and throws the instance away. Nothing survives from one
//     calculation to the next: no allocator state, no stale work budget after a
//     trap, no memory grown by an earlier request, and every calculation starts
//     from the same bytes of memory. There is no "dead instance" to track;
//   - the instance is given five functions, the only ones the module imports:
//     `fd_read` (standard input is the request text), `fd_write` (standard output
//     is collected; any other descriptor is closed), `environ_sizes_get` and
//     `environ_get` (the environment is empty) and `proc_exit`. A module that
//     imports anything else, or exports anything but `memory`, `_start` and
//     `__main_void` (rustc's own export of `main`), is refused when it is
//     instantiated;
//   - a request is encoded with TextEncoder after a check that it has no lone
//     surrogate (TextEncoder would turn one into U+FFFD and the engine would
//     compute on a string the caller did not write) and no line break (a
//     request is one line of the module's input);
//   - the output is decoded strictly, and a batch must come back with exactly
//     one response line per request, or the call fails.
//
// A trap (WebAssembly.RuntimeError, a host RangeError such as the host's own
// stack running out, a non-zero `proc_exit`) is an EngineTrapError, whatever the
// cause inside the module: a failed allocation under the module's memory
// ceiling, an overflow of its stack, a defect.

import { MODULE_SHA256 } from "./digest.generated.ts";
import { sha256Hex } from "./sha256.ts";

export const SUPPORTED_PROTOCOL = 1;

/**
 * The longest request, in bytes of UTF-8, that the loader passes on by default: the module's own limit
 * (rust/crates/module, `MAX_REQUEST_BYTES`), which it also enforces by itself. The module's memory ceiling
 * (1 GiB) is sized for it: the engine's working memory is up to about 95 times the size of a request made of
 * many small nested values, so 4 MiB needs at most about 400 MiB (rust/js/README.md has the measurements).
 * The largest request of the conformance corpus is 210 KB.
 */
export const DEFAULT_MAX_REQUEST_BYTES = 4 * 1024 * 1024;

export interface EngineInfo {
  readonly engine: string;
  readonly reference: string;
  readonly protocol: number;
  readonly ops: readonly string[];
}

export interface Engine {
  /** One call on the wire: request text in, response text out, in a fresh instance. */
  call(requestText: string): string;
  /** A batch in one fresh instance: one response text per request text, in order. */
  callMany(requestTexts: readonly string[]): string[];
  /** What the module says it is (its `info` op), read once at instantiation. */
  info(): EngineInfo;
}

/** The module could not be loaded: not WebAssembly, not this module, not the pinned bytes, or a protocol this loader does not speak. */
export class EngineLoadError extends Error {
  override readonly name: string = "EngineLoadError";
}

/** The module trapped, ran out of the host's stack or memory, or exited with a failure: nothing it wrote is a result. */
export class EngineTrapError extends Error {
  override readonly name: string = "EngineTrapError";
}

/** The module ran and what it wrote is not one valid response line per request. */
export class EngineResponseError extends Error {
  override readonly name: string = "EngineResponseError";
}

export type RequestRefusal = "not-a-string" | "lone-surrogate" | "line-break" | "too-large";

/** The request could not be sent; no instance was made. */
export class EngineRequestError extends Error {
  override readonly name: string = "EngineRequestError";
  readonly reason: RequestRefusal;

  constructor(reason: RequestRefusal, message: string) {
    super(message);
    this.reason = reason;
  }
}

/** What `runProgram` does besides running the program. */
export interface ProgramOptions {
  /** The most bytes one `fd_read` delivers, to test that the module copes with short reads. Default: as many as it asks for. */
  readonly maxBytesPerRead?: number;
  /** The most bytes one `fd_write` accepts, to test that the module copes with short writes. Default: all it offers. */
  readonly maxBytesPerWrite?: number;
  /**
   * Called around every run with the instance's linear memory: `"before-start"` once the instance exists and
   * `_start` has not run, and `"after-run"` when it has returned, exited or trapped. Memory only grows, so its size
   * after the run is the high-water mark. It is how the ceiling in rust/.cargo/config.toml is measured
   * (rust/js/memory-probe.ts) and how the stack is (rust/js/stack-probe.ts, which paints it first).
   */
  readonly observe?: (memory: WebAssembly.Memory, phase: "before-start" | "after-run") => void;
}

export interface InstantiateOptions extends ProgramOptions {
  /** Refuse a request whose UTF-8 encoding is longer than this many bytes, before it reaches the module. Default: DEFAULT_MAX_REQUEST_BYTES. */
  readonly maxRequestBytes?: number;
  /**
   * The SHA-256 (64 lowercase hex digits) the bytes must have. Default: the digest the build pinned.
   * Only bytes can be verified: with a `WebAssembly.Module` this is an error, since a compiled module has no bytes to hash.
   */
  readonly expectedSha256?: string;
  /** `false` skips the digest check of the bytes. For a module that is deliberately not the pinned one (a test build). */
  readonly verify?: boolean;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** Whether `text` holds a UTF-16 code unit in D800-DFFF that is not half of a pair. */
export function hasLoneSurrogate(text: string): boolean {
  return LONE_SURROGATE.test(text);
}

export const WASI = "wasi_snapshot_preview1";
export const IMPORTED = ["environ_get", "environ_sizes_get", "fd_read", "fd_write", "proc_exit"];
export const EXPORTED = ["__main_void", "_start", "memory"];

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

function field(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, name) : undefined;
}

function checkInterface(module: WebAssembly.Module): void {
  for (const entry of WebAssembly.Module.imports(module)) {
    if (entry.module !== WASI || entry.kind !== "function" || !IMPORTED.includes(entry.name)) {
      throw new EngineLoadError(`the module imports ${entry.module}.${entry.name} (${entry.kind}): it is not the engine, which imports only ${IMPORTED.join(", ")}`);
    }
  }
  const exported = WebAssembly.Module.exports(module);
  for (const entry of exported) {
    if (!EXPORTED.includes(entry.name)) throw new EngineLoadError(`the module exports ${entry.name}: it is not the engine, which exports only ${EXPORTED.join(", ")}`);
  }
  for (const needed of ["_start", "memory"]) {
    if (!exported.some((entry) => entry.name === needed)) throw new EngineLoadError(`the module exports no ${needed}`);
  }
}

/**
 * Runs `_start` of a fresh instance of `module` with `input` as standard input and returns what it wrote to
 * standard output, the bytes as they are: no line is checked or decoded. This is what `instantiate` is built on,
 * exported for a host that has bytes already and for tests that must send what no string can be (invalid UTF-8).
 * The module's imports and exports are not checked here; `instantiate` does that once.
 */
export function runProgram(module: WebAssembly.Module, input: Uint8Array, options: ProgramOptions = {}): Uint8Array {
  const shim = {
    maxBytesPerRead: options.maxBytesPerRead ?? Number.POSITIVE_INFINITY,
    maxBytesPerWrite: options.maxBytesPerWrite ?? Number.POSITIVE_INFINITY,
    observe: options.observe,
  };
  let memory: WebAssembly.Memory | undefined;
  let offset = 0;
  const chunks: Uint8Array[] = [];
  let written = 0;

  const linear = (): WebAssembly.Memory => {
    if (memory === undefined) throw new EngineTrapError("the module called the host before it had a memory");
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
      for (let index = 0; index < iovecCount && offset < input.length && total < shim.maxBytesPerRead; index += 1) {
        const pointer = view.getUint32(iovecs + index * 8, true);
        const length = view.getUint32(iovecs + index * 8 + 4, true);
        const count = Math.min(length, input.length - offset, shim.maxBytesPerRead - total);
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
      for (let index = 0; index < iovecCount && total < shim.maxBytesPerWrite; index += 1) {
        const pointer = view.getUint32(iovecs + index * 8, true);
        const length = view.getUint32(iovecs + index * 8 + 4, true);
        const count = Math.min(length, shim.maxBytesPerWrite - total);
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
    if (!(exported instanceof WebAssembly.Memory)) throw new EngineLoadError("the module exports no memory");
    memory = exported;
    const start = instance.exports._start;
    if (typeof start !== "function") throw new EngineLoadError("the module exports no _start");
    shim.observe?.(exported, "before-start");
    start();
  } catch (error) {
    if (error instanceof Exit) {
      if (error.code !== 0) throw new EngineTrapError(`the module exited with code ${error.code}`);
    } else if (error instanceof WebAssembly.RuntimeError || error instanceof RangeError) {
      throw new EngineTrapError(`the module trapped: ${describe(error)}`, { cause: error });
    } else throw error;
  } finally {
    if (memory !== undefined) shim.observe?.(memory, "after-run");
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

/** The response lines in `output`, which must be strict UTF-8 and exactly `count` lines, each ending in a line feed. */
export function decodeResponses(output: Uint8Array, count: number): string[] {
  let text: string;
  try {
    text = decoder.decode(output);
  } catch (error) {
    throw new EngineResponseError("the module's output is not UTF-8", { cause: error });
  }
  if (count === 0) {
    if (text !== "") throw new EngineResponseError(`the module answered ${output.length} bytes to no request`);
    return [];
  }
  if (!text.endsWith("\n")) throw new EngineResponseError(`the module's output does not end with a line end (${output.length} bytes)`);
  const responses = text.slice(0, -1).split("\n");
  if (responses.length !== count) throw new EngineResponseError(`the module answered ${responses.length} lines to ${count} requests`);
  return responses;
}

function parseInfo(text: string): EngineInfo {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new EngineLoadError(`the module's answer to info is not JSON: ${text.slice(0, 200)}`, { cause: error });
  }
  const value = field(parsed, "ok") === true ? field(parsed, "value") : undefined;
  const engine = field(value, "engine");
  const reference = field(value, "reference");
  const protocol = field(value, "protocol");
  const ops = field(value, "ops");
  if (
    typeof engine !== "string" ||
    typeof reference !== "string" ||
    typeof protocol !== "number" ||
    !Array.isArray(ops) ||
    !ops.every((op): op is string => typeof op === "string")
  ) {
    throw new EngineLoadError(`the module's answer to info is not an engine description: ${text.slice(0, 200)}`);
  }
  return Object.freeze({ engine, reference, protocol, ops: Object.freeze([...ops]) });
}

export function instantiate(source: Uint8Array | WebAssembly.Module, options: InstantiateOptions = {}): Engine {
  const maxRequestBytes = options.maxRequestBytes ?? DEFAULT_MAX_REQUEST_BYTES;
  if (!(Number.isSafeInteger(maxRequestBytes) && maxRequestBytes >= 0)) throw new RangeError("maxRequestBytes is a non-negative integer");
  if (!((options.maxBytesPerRead ?? 1) >= 1) || !((options.maxBytesPerWrite ?? 1) >= 1)) throw new RangeError("maxBytesPerRead and maxBytesPerWrite are at least 1");

  let module: WebAssembly.Module;
  if (source instanceof WebAssembly.Module) {
    if (options.expectedSha256 !== undefined) throw new EngineLoadError("a compiled WebAssembly.Module has no bytes to check against expectedSha256: pass the bytes");
    module = source;
  } else {
    const bytes = new Uint8Array(source);
    if (options.verify !== false) {
      const expected = options.expectedSha256 ?? MODULE_SHA256;
      if (!/^[0-9a-f]{64}$/.test(expected)) throw new EngineLoadError("expectedSha256 is 64 lowercase hexadecimal digits");
      const actual = sha256Hex(bytes);
      if (actual !== expected) throw new EngineLoadError(`the module's SHA-256 is ${actual}, not the ${expected} that was pinned: it is not the module that was built`);
    }
    try {
      module = new WebAssembly.Module(bytes);
    } catch (error) {
      throw new EngineLoadError(`the module cannot be compiled: ${describe(error)}`, { cause: error });
    }
  }
  checkInterface(module);

  const requestBytes = (requestText: unknown): Uint8Array => {
    if (typeof requestText !== "string") throw new EngineRequestError("not-a-string", "a request is a string of JSON text");
    if (hasLoneSurrogate(requestText)) {
      throw new EngineRequestError("lone-surrogate", "the request holds a lone surrogate; encoding it would silently change it to U+FFFD");
    }
    if (requestText.includes("\n")) {
      throw new EngineRequestError("line-break", "a request is one line of the module's input, and this one holds a line feed (JSON.stringify never writes one)");
    }
    const bytes = encoder.encode(requestText);
    if (bytes.length > maxRequestBytes) throw new EngineRequestError("too-large", `the request is ${bytes.length} bytes, the limit is ${maxRequestBytes}`);
    return bytes;
  };

  const batch = (requestTexts: readonly string[]): string[] => {
    const encoded = requestTexts.map(requestBytes);
    if (encoded.length === 0) return [];
    let size = 0;
    for (const bytes of encoded) size += bytes.length + 1;
    const input = new Uint8Array(size);
    let at = 0;
    for (const bytes of encoded) {
      input.set(bytes, at);
      at += bytes.length;
      input[at] = 0x0a;
      at += 1;
    }
    const output = runProgram(module, input, options);
    return decodeResponses(output, encoded.length);
  };

  const info = (() => {
    const parsed = parseInfo(batch(['{"op":"info"}']).join(""));
    if (parsed.protocol !== SUPPORTED_PROTOCOL) throw new EngineLoadError(`the module speaks protocol ${parsed.protocol}, this loader speaks ${SUPPORTED_PROTOCOL}`);
    return parsed;
  })();

  return {
    info: () => info,
    call: (requestText) => batch([requestText]).join(""),
    callMany: (requestTexts) => batch(requestTexts),
  };
}
