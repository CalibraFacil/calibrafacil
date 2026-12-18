// The loader of the engine's WebAssembly module: the same file runs unmodified
// in Node, Bun, Deno and a browser. It uses `WebAssembly`, `TextEncoder` and
// `TextDecoder` and nothing else (rust/js/tsconfig.json type-checks it against
// the WebWorker library alone, with no DOM and no Node types).
//
//   const engine = instantiate(bytes);           // bytes: Uint8Array of the .wasm
//   const response = engine.call(requestText);   // JSON text in, JSON text out
//
// The protocol is rust/README.md's: one request text in, one response text out.
// This file does not interpret either; it moves them across the boundary and
// keeps the module's memory honest:
//
//   - a request is encoded with TextEncoder after a check that it has no lone
//     surrogate: TextEncoder would turn one into U+FFFD and the engine would
//     compute on a string the caller did not write;
//   - every buffer allocated in the module is freed on every path out of
//     `call`, including the ones that throw;
//   - no view of the module's memory outlives the moment it is made: memory
//     growth detaches the old ArrayBuffer, so each use asks `memory.buffer`
//     again and each view is dropped before the next call into the module;
//   - when the module traps (WebAssembly.RuntimeError, or the RangeError a host
//     raises when the module exhausts the host's stack) the instance is marked
//     dead and EngineTrapError is thrown: the module's memory is then in an
//     unknown state, so the instance never runs again and the caller makes a
//     new one with `instantiate` (pass the same WebAssembly.Module to skip
//     compiling it again).

export const SUPPORTED_PROTOCOL = 1;

export interface EngineInfo {
  readonly engine: string;
  readonly reference: string;
  readonly protocol: number;
  readonly waves: readonly string[];
}

export interface Engine {
  /** One call on the wire: request text in, response text out. */
  call(requestText: string): string;
  /** What the loaded module says it is (its `version` export), read once at instantiation. */
  info(): EngineInfo;
  /** False once the module has trapped: every later `call` throws EngineTrapError. */
  readonly alive: boolean;
  /** The size of the module's linear memory. It only grows; recycle the instance to give it back. */
  memoryBytes(): number;
}

/** The module could not be loaded: not WebAssembly, not this module, or a protocol this loader does not speak. */
export class EngineLoadError extends Error {
  override readonly name: string = "EngineLoadError";
}

/** The module trapped, or refused to free a buffer it handed out; the instance is dead. */
export class EngineTrapError extends Error {
  override readonly name: string = "EngineTrapError";
}

export type RequestRefusal = "not-a-string" | "lone-surrogate" | "too-large" | "out-of-memory";

export interface InstantiateOptions {
  /**
   * Refuse a request whose UTF-8 encoding is longer than this many bytes, before it reaches the module.
   * The engine's working memory is about 50 times the size of a request made of many small values
   * (measured: a 38 MiB array of numbers takes 1.8 GiB, one of 134 MiB runs out of the 32-bit address
   * space and traps the module), so a host that takes requests from others sets this. No limit by default:
   * the engine answers whatever the reference would.
   */
  readonly maxRequestBytes?: number;
}

/** The request could not be run; the instance is unharmed. */
export class EngineRequestError extends Error {
  override readonly name: string = "EngineRequestError";
  readonly reason: RequestRefusal;

  constructor(reason: RequestRefusal, message: string) {
    super(message);
    this.reason = reason;
  }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** Whether `text` holds a UTF-16 code unit in D800-DFFF that is not half of a pair. */
export function hasLoneSurrogate(text: string): boolean {
  return LONE_SURROGATE.test(text);
}

function isTrap(error: unknown): boolean {
  return error instanceof WebAssembly.RuntimeError || error instanceof RangeError;
}

function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

function field(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, name) : undefined;
}

function parseInfo(text: string): EngineInfo {
  const parsed: unknown = JSON.parse(text);
  const engine = field(parsed, "engine");
  const reference = field(parsed, "reference");
  const protocol = field(parsed, "protocol");
  const waves = field(parsed, "waves");
  if (
    typeof engine !== "string" ||
    typeof reference !== "string" ||
    typeof protocol !== "number" ||
    !Array.isArray(waves) ||
    !waves.every((wave): wave is string => typeof wave === "string")
  ) {
    throw new EngineLoadError(`the module's version answer is not an engine description: ${text}`);
  }
  return Object.freeze({ engine, reference, protocol, waves: Object.freeze([...waves]) });
}

export function instantiate(source: Uint8Array | WebAssembly.Module, options: InstantiateOptions = {}): Engine {
  const maxRequestBytes = options.maxRequestBytes ?? Number.POSITIVE_INFINITY;
  let module: WebAssembly.Module;
  let instance: WebAssembly.Instance;
  try {
    // The copy (a few hundred KiB) also makes the bytes a plain ArrayBuffer's, which is what the API takes.
    module = source instanceof WebAssembly.Module ? source : new WebAssembly.Module(new Uint8Array(source));
    const imports = WebAssembly.Module.imports(module);
    if (imports.length > 0) throw new EngineLoadError(`the module imports ${imports.map((entry) => `${entry.module}.${entry.name}`).join(", ")}: it is not the engine`);
    instance = new WebAssembly.Instance(module, {});
  } catch (error) {
    if (error instanceof EngineLoadError) throw error;
    throw new EngineLoadError(`the module cannot be instantiated: ${describe(error)}`, { cause: error });
  }

  const memory = instance.exports.memory;
  if (!(memory instanceof WebAssembly.Memory)) throw new EngineLoadError("the module exports no memory");

  const exportedFunction = (name: string): ((...args: number[]) => unknown) => {
    const value = instance.exports[name];
    if (typeof value !== "function") throw new EngineLoadError(`the module exports no function ${name}`);
    return (...args) => value(...args);
  };
  const rawAlloc = exportedFunction("alloc");
  const rawDealloc = exportedFunction("dealloc");
  const rawCall = exportedFunction("call");
  const rawVersion = exportedFunction("version");

  let alive = true;

  /** Runs one entry into the module; a trap kills the instance. */
  const enter = <T>(body: () => unknown, accept: (result: unknown) => T): T => {
    if (!alive) throw new EngineTrapError("the module trapped earlier: make a new instance");
    let result: unknown;
    try {
      result = body();
    } catch (error) {
      if (!isTrap(error)) throw error;
      alive = false;
      throw new EngineTrapError(`the module trapped: ${describe(error)}`, { cause: error });
    }
    return accept(result);
  };

  // An i32 result is signed in JavaScript; an address past 2 GiB would be negative.
  const unsigned = (result: unknown): number => {
    if (typeof result !== "number") throw new EngineLoadError("the module returned a non-number where an i32 belongs");
    return result >>> 0;
  };
  const packedParts = (result: unknown): { address: number; length: number } | undefined => {
    if (typeof result !== "bigint") throw new EngineLoadError("the module returned a non-bigint where an i64 belongs");
    const packed = BigInt.asUintN(64, result);
    if (packed === 0n) return undefined;
    return { address: Number(packed >> 32n), length: Number(packed & 0xffff_ffffn) };
  };

  const allocate = (length: number): number => enter(() => rawAlloc(length), unsigned);
  const free = (address: number, length: number): void => {
    const freed = enter(() => rawDealloc(address, length), unsigned);
    if (freed !== 1) {
      alive = false;
      throw new EngineTrapError(`the module refused to free its own buffer (${address}, ${length}): its allocator state cannot be trusted`);
    }
  };

  /** Reads a response buffer the module handed out into a string and gives the buffer back. */
  const takeText = (parts: { address: number; length: number }): string => {
    try {
      return decoder.decode(new Uint8Array(memory.buffer, parts.address, parts.length));
    } finally {
      if (alive) free(parts.address, parts.length);
    }
  };

  const info = enter(
    () => rawVersion(),
    (result) => {
      const parts = packedParts(result);
      if (parts === undefined) throw new EngineLoadError("the module could not answer `version`");
      return parseInfo(takeText(parts));
    },
  );
  if (info.protocol !== SUPPORTED_PROTOCOL) {
    throw new EngineLoadError(`the module speaks protocol ${info.protocol}, this loader speaks ${SUPPORTED_PROTOCOL}`);
  }

  return {
    get alive() {
      return alive;
    },
    info: () => info,
    memoryBytes: () => memory.buffer.byteLength,
    call(requestText: string): string {
      if (typeof requestText !== "string") throw new EngineRequestError("not-a-string", "a request is a string of JSON text");
      if (hasLoneSurrogate(requestText)) {
        throw new EngineRequestError("lone-surrogate", "the request holds a lone surrogate; encoding it would silently change it to U+FFFD");
      }
      const bytes = encoder.encode(requestText);
      if (bytes.length > maxRequestBytes) throw new EngineRequestError("too-large", `the request is ${bytes.length} bytes, the limit is ${maxRequestBytes}`);
      const requestAddress = allocate(bytes.length);
      if (requestAddress === 0) throw new EngineRequestError("out-of-memory", `the module cannot allocate ${bytes.length} bytes for the request`);
      try {
        new Uint8Array(memory.buffer, requestAddress, bytes.length).set(bytes);
        const parts = enter(() => rawCall(requestAddress, bytes.length), packedParts);
        if (parts === undefined) throw new EngineRequestError("out-of-memory", "the module refused the call or has no memory for the response");
        return takeText(parts);
      } finally {
        if (alive) free(requestAddress, bytes.length);
      }
    },
  };
}
