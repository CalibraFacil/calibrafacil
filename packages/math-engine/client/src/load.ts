// Loading the module, once, on any host: `await loadMathEngine(source)`.
//
// Initialisation is asynchronous (fetching or reading the file, hashing it,
// `WebAssembly.compile`, which browsers require off the synchronous path for a
// module this size); every call afterwards is synchronous. The steps:
//
//   1. the bytes: given, from a `Response`, fetched from a URL, read from a file
//      (Node, Bun, Deno), or, when no source is given, the module that ships
//      beside this file (client/wasm/), by its URL relative to this module,
//      which Vite turns into an emitted asset and Node, Bun and Deno read as a
//      file;
//   2. a copy of them, so that what is hashed is what is compiled;
//   3. their SHA-256 (`crypto.subtle` where it exists, else sha256.ts) against
//      the pinned digest (module-digest.generated.ts) or the one the caller
//      expects: bytes that merely load are refused;
//   4. `WebAssembly.compile`, and the module's interface (five WASI imports,
//      three exports);
//   5. one `info` call, whose contract version, operations and limits must be
//      the ones protocol.ts describes: a module that speaks another protocol
//      is refused here, not at its first result.
//
// A compiled `WebAssembly.Module` (a Cloudflare Worker's wasm import) has no
// bytes to hash: the caller must state which module it compiled (`sha256`,
// required), the engine uses it as it is, and `identity.verified` and every
// result's `build.moduleVerified` are false, so that no record claims a check
// that was not made. Where there are bytes, the digest is always computed from
// them, never assumed.

import { decodeEnvelope, decodeInfo } from "./decode.ts";
import { createEngine, moduleRunner } from "./engine.ts";
import type { MathEngine, MathEngineIdentity } from "./engine.ts";
import { MathEngineLoadError } from "./errors.ts";
import { MODULE_SHA256 } from "./module-digest.generated.ts";
import { BOUNDARY_LIMITS, CONTRACT_VERSION, FORMULA_LIMITS, OPERATIONS } from "./protocol.ts";
import { sha256Hex } from "./sha256.ts";
import type { InfoResult } from "./types.ts";
import { checkInterface } from "./wasi.ts";

/**
 * Where the module comes from. Omitted: the module shipped with the client (client/wasm/calibra_math_engine.wasm).
 * A compiled module has no bytes to verify: `sha256` is the digest of the module the caller compiled, which results
 * record with `build.moduleVerified: false`.
 */
export type MathEngineSource =
  | { readonly bytes: ArrayBufferLike | ArrayBufferView }
  | { readonly response: Response | PromiseLike<Response> }
  | { readonly url: string | URL }
  | { readonly path: string | URL }
  | { readonly module: WebAssembly.Module; readonly sha256: string };

export interface LoadOptions {
  /** The SHA-256 the bytes must have (64 lowercase hex digits). Default: the digest pinned with the client. */
  readonly expectedSha256?: string;
}

/** The SHA-256 of the module pinned with this client. */
export const PINNED_MODULE_SHA256: string = MODULE_SHA256;

/** The URL of the module shipped with the client, relative to this file (a `file:` URL under Node, Bun and Deno; an asset URL under Vite). */
export function defaultModuleUrl(): URL {
  return new URL("../wasm/calibra_math_engine.wasm", import.meta.url);
}

const HEX_DIGEST = /^[0-9a-f]{64}$/;

type Bytes = Uint8Array<ArrayBuffer>;

function copy(source: ArrayBufferLike | ArrayBufferView): Bytes {
  const view = ArrayBuffer.isView(source) ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength) : new Uint8Array(source);
  const bytes = new Uint8Array(view.length);
  bytes.set(view);
  return bytes;
}

async function readFile(location: string | URL): Promise<Bytes> {
  const specifier = "node:fs/promises";
  let fs: unknown;
  try {
    fs = await import(/* @vite-ignore */ specifier);
  } catch (error) {
    throw new MathEngineLoadError("fetch", `this host cannot read a file (no ${specifier}): give the module's bytes, a Response or a URL`, { cause: error });
  }
  const read: unknown = typeof fs === "object" && fs !== null ? Reflect.get(fs, "readFile") : undefined;
  if (typeof read !== "function") throw new MathEngineLoadError("fetch", `${specifier} has no readFile`);
  try {
    const contents: unknown = await Reflect.apply(read, fs, [location]);
    if (!(contents instanceof Uint8Array)) throw new MathEngineLoadError("fetch", `reading ${String(location)} gave no bytes`);
    return copy(contents);
  } catch (error) {
    if (error instanceof MathEngineLoadError) throw error;
    throw new MathEngineLoadError("fetch", `the module cannot be read from ${String(location)}`, { cause: error });
  }
}

async function fromResponse(pending: Response | PromiseLike<Response>): Promise<Bytes> {
  let response: Response;
  try {
    response = await pending;
  } catch (error) {
    throw new MathEngineLoadError("fetch", `the module could not be fetched: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  if (!response.ok) throw new MathEngineLoadError("fetch", `the module could not be fetched from ${response.url || "its URL"}: HTTP ${response.status}`);
  try {
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    throw new MathEngineLoadError("fetch", `the module's bytes could not be read from ${response.url || "its response"}`, { cause: error });
  }
}

function pageUrl(): string | undefined {
  const location: unknown = Reflect.get(globalThis, "location");
  const href: unknown = typeof location === "object" && location !== null ? Reflect.get(location, "href") : undefined;
  return typeof href === "string" ? href : undefined;
}

async function fromUrl(url: string | URL): Promise<Bytes> {
  let location: URL;
  try {
    location = typeof url === "string" ? new URL(url, pageUrl()) : url;
  } catch (error) {
    throw new MathEngineLoadError("source", `${String(url)} is not a URL`, { cause: error });
  }
  if (location.protocol === "file:") return readFile(location);
  try {
    return await fromResponse(fetch(location));
  } catch (error) {
    if (error instanceof MathEngineLoadError) throw error;
    throw new MathEngineLoadError("fetch", `the module could not be fetched from ${location.href}`, { cause: error });
  }
}

async function digestOf(bytes: Bytes): Promise<string> {
  const subtle: unknown = Reflect.get(Reflect.get(globalThis, "crypto") ?? {}, "subtle");
  if (typeof subtle === "object" && subtle !== null && typeof Reflect.get(subtle, "digest") === "function") {
    try {
      const digest: unknown = await Reflect.apply(Reflect.get(subtle, "digest"), subtle, ["SHA-256", bytes]);
      if (digest instanceof ArrayBuffer) {
        let hex = "";
        for (const byte of new Uint8Array(digest)) hex += byte.toString(16).padStart(2, "0");
        return hex;
      }
    } catch {
      return sha256Hex(bytes);
    }
  }
  return sha256Hex(bytes);
}

/**
 * Whether `error`, thrown by `WebAssembly.compile`, is the host refusing to compile WebAssembly at all rather than these
 * bytes: a Content-Security-Policy whose `script-src` lacks `'wasm-unsafe-eval'`. What each engine throws:
 *
 * - Chromium (Chrome, Edge, Electron): a `WebAssembly.CompileError`, "WebAssembly.compile(): Refused to compile or
 *   instantiate WebAssembly module because 'unsafe-eval' is not an allowed source of script in the following Content
 *   Security Policy directive: …" (newer builds name `'wasm-unsafe-eval'`);
 * - WebKit (Safari): an `EvalError`, "Refused to create a WebAssembly object because 'unsafe-eval' or
 *   'wasm-unsafe-eval' is not an allowed source of script …";
 * - Gecko (Firefox): a `WebAssembly.CompileError`, "call to WebAssembly.compile() blocked by CSP".
 *
 * - V8 under an embedder that forbids code generation without naming a policy: "Wasm code generation disallowed by
 *   embedder".
 *
 * A module that is not WebAssembly is a `CompileError` with none of these words. An `EvalError` is never a fault of the
 * bytes, so it is the policy whatever its text.
 */
export function isPolicyRefusal(error: unknown): boolean {
  if (error instanceof EvalError) return true;
  if (!(error instanceof Error)) return false;
  return /Content[- ]Security[- ]Policy|\bCSP\b|unsafe-eval|code generation disallowed/i.test(error.message);
}

async function compile(bytes: Bytes): Promise<WebAssembly.Module> {
  try {
    return await WebAssembly.compile(bytes);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    if (isPolicyRefusal(error)) {
      throw new MathEngineLoadError("policy", `the host refused to compile WebAssembly (the page's Content-Security-Policy needs 'wasm-unsafe-eval' in script-src): ${detail}`, { cause: error });
    }
    throw new MathEngineLoadError("compile", `the module cannot be compiled: ${detail}`, { cause: error });
  }
}

function sameList(found: readonly string[], expected: readonly string[]): boolean {
  return found.length === expected.length && found.every((item, index) => item === expected[index]);
}

/** Refuses a module whose `info` is not the protocol protocol.ts describes. */
export function checkInfo(info: InfoResult): void {
  const problems: string[] = [];
  if (info.contractVersion !== CONTRACT_VERSION) problems.push(`contract version ${info.contractVersion}, this client speaks ${CONTRACT_VERSION}`);
  if (!sameList(info.operations, Object.keys(OPERATIONS))) problems.push(`operations ${info.operations.join(", ")}`);
  for (const [name, value] of Object.entries(BOUNDARY_LIMITS)) {
    const found: unknown = Reflect.get(info.limits, name);
    if (found !== String(value)) problems.push(`limit ${name} is ${String(found)}, not ${value}`);
  }
  for (const [name, limit] of Object.entries(FORMULA_LIMITS)) {
    const foundDefault: unknown = Reflect.get(info.formulaLimits.default, name);
    const foundCeiling: unknown = Reflect.get(info.formulaLimits.ceiling, name);
    if (foundDefault !== String(limit.default) || foundCeiling !== String(limit.ceiling)) problems.push(`formula limit ${name} is ${String(foundDefault)}/${String(foundCeiling)}, not ${limit.default}/${limit.ceiling}`);
  }
  if (problems.length > 0) throw new MathEngineLoadError("protocol", `the module does not speak the protocol this client was written for: ${problems.join("; ")}`);
}

const compiled = new WeakMap<MathEngine, WebAssembly.Module>();

/** The compiled module an engine of `loadMathEngine` runs, to hand to a worker (structured clone keeps it compiled). */
export function compiledModuleOf(engine: MathEngine): WebAssembly.Module | undefined {
  return compiled.get(engine);
}

/** The module's answer to `info`; a module that traps, answers nothing, refuses or answers what does not decode is not this client's engine. */
function askInfo(run: ReturnType<typeof moduleRunner>): InfoResult {
  let line: string | undefined;
  try {
    line = run([new TextEncoder().encode('{"op":"info"}')])[0];
  } catch (error) {
    if (error instanceof MathEngineLoadError) throw error;
    throw new MathEngineLoadError("protocol", `the module did not answer info: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  if (line === undefined) throw new MathEngineLoadError("protocol", "the module did not answer info");
  try {
    const envelope = decodeEnvelope(line);
    if (!envelope.ok) throw new MathEngineLoadError("protocol", `the module refused info: ${envelope.error.code}`);
    return decodeInfo(envelope.result, envelope.at);
  } catch (error) {
    if (error instanceof MathEngineLoadError) throw error;
    throw new MathEngineLoadError("protocol", `the module's answer to info is not this protocol: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
}

/** Builds the engine over a compiled module: its interface, then its `info`. */
export function engineFromModule(module: WebAssembly.Module, moduleSha256: string, verified: boolean): MathEngine {
  checkInterface(module);
  const run = moduleRunner(module);
  const info = askInfo(run);
  checkInfo(info);
  const identity: MathEngineIdentity = Object.freeze({ engineVersion: info.engineVersion, contractVersion: info.contractVersion, moduleSha256, verified });
  const engine = createEngine(run, identity, info);
  compiled.set(engine, module);
  return engine;
}

/** The bytes of `source`, copied. */
export async function moduleBytes(source: Exclude<MathEngineSource, { readonly module: WebAssembly.Module }>): Promise<Bytes> {
  if ("bytes" in source) return copy(source.bytes);
  if ("response" in source) return fromResponse(source.response);
  if ("path" in source) return readFile(source.path);
  return fromUrl(source.url);
}

/** Checks `bytes` against the expected digest and compiles them. */
export async function verifyAndCompile(bytes: Bytes, options: LoadOptions = {}): Promise<{ module: WebAssembly.Module; sha256: string }> {
  const expected = options.expectedSha256 ?? MODULE_SHA256;
  if (!HEX_DIGEST.test(expected)) throw new MathEngineLoadError("source", "expectedSha256 is 64 lowercase hexadecimal digits");
  const actual = await digestOf(bytes);
  if (actual !== expected) throw new MathEngineLoadError("digest", `the module's SHA-256 is ${actual}, not the ${expected} that was pinned: it is not the module that was built`);
  return { module: await compile(bytes), sha256: actual };
}

/**
 * Loads the engine: reads the module, verifies its digest, compiles it, checks that it speaks this client's protocol.
 * Every method of the engine it resolves to is synchronous.
 */
export async function loadMathEngine(source?: MathEngineSource, options: LoadOptions = {}): Promise<MathEngine> {
  if (source !== undefined && "module" in source) {
    if (!(source.module instanceof WebAssembly.Module)) throw new MathEngineLoadError("source", "source.module is not a WebAssembly.Module");
    const sha256: unknown = Reflect.get(source, "sha256");
    if (typeof sha256 !== "string") throw new MathEngineLoadError("source", "a compiled module has no bytes to verify: state the SHA-256 of the module you compiled as source.sha256");
    if (!HEX_DIGEST.test(sha256)) throw new MathEngineLoadError("source", "source.sha256 is 64 lowercase hexadecimal digits");
    if (options.expectedSha256 !== undefined && options.expectedSha256 !== sha256) throw new MathEngineLoadError("digest", `source.sha256 is ${sha256}, the caller expects ${options.expectedSha256}`);
    return engineFromModule(source.module, sha256, false);
  }
  const bytes = await moduleBytes(source ?? { url: defaultModuleUrl() });
  const { module, sha256 } = await verifyAndCompile(bytes, options);
  return engineFromModule(module, sha256, true);
}
