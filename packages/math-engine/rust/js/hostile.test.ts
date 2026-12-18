// What the module and its loader do with input nobody should send, and with
// hosts that misbehave: a request of 5 MB, nesting 10 000 deep, bytes that are
// not UTF-8, a request that exhausts the module's memory ceiling or the host's
// stack, a module that is not the pinned one, and 100 000 calls in a row. Run
// under Node (the runner of the test files is node:test):
//
//   node --test rust/js/hostile.test.ts
//
// The module is js/calibra_math_engine.wasm: build it first (pnpm wasm:build).
// Two tests build a variant of it (a small memory ceiling, a small stack) into
// a temporary directory. The numbers a reader wants are printed.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { setFlagsFromString } from "node:v8";
import { WASI } from "node:wasi";
import {
  DEFAULT_MAX_REQUEST_BYTES,
  EXPORTED,
  EngineLoadError,
  EngineRequestError,
  EngineResponseError,
  EngineTrapError,
  IMPORTED,
  WASI as WASI_MODULE_NAME,
  decodeResponses,
  instantiate,
  runProgram,
} from "./engine.ts";
import { MAX_JSON_DEPTH, WIDE_LIMITS, canonicalJsonNesting, deepRequests, formulaNesting } from "./deep-requests.ts";

const here = dirname(fileURLToPath(import.meta.url));
const rustDir = join(here, "..");
const wasmPath = join(here, "calibra_math_engine.wasm");
const wasmBytes = new Uint8Array(readFileSync(wasmPath));
const compiled = new WebAssembly.Module(wasmBytes);
const MiB = 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function parse(text: string): unknown {
  return JSON.parse(text);
}

function field(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, name) : undefined;
}

function lines(output: Uint8Array): string[] {
  const text = decoder.decode(output);
  return text === "" ? [] : text.slice(0, -1).split("\n");
}

const NOT_UTF8 = '{"protocolError":"the request is not UTF-8"}';
const HASH_ABC = '{"ok":true,"value":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}';
const ABC = '{"op":"stableHash","args":["abc"]}';

test("the module imports the five WASI functions and exports memory, _start and rustc's __main_void, and the loader agrees with the build's pins", () => {
  const pins: unknown = JSON.parse(readFileSync(join(rustDir, "build-pins.json"), "utf8"));
  const imports = WebAssembly.Module.imports(compiled);
  assert.deepEqual(
    imports.map((entry) => `${entry.module}.${entry.name}:${entry.kind}`).sort(),
    ["environ_get", "environ_sizes_get", "fd_read", "fd_write", "proc_exit"].map((name) => `wasi_snapshot_preview1.${name}:function`),
  );
  assert.deepEqual(
    WebAssembly.Module.exports(compiled).map((entry) => entry.name).sort(),
    ["__main_void", "_start", "memory"],
  );
  assert.deepEqual([...IMPORTED].sort(), field(pins, "imports"));
  assert.deepEqual([...EXPORTED].sort(), field(pins, "exports"));
  assert.equal(WASI_MODULE_NAME, field(pins, "importModule"));
});

test("the loader reads the module's own description, and refuses bytes that are not the pinned module", () => {
  const engine = instantiate(wasmBytes);
  assert.equal(engine.info().protocol, 1);
  assert.equal(engine.info().engine, engine.info().reference);
  assert.ok(engine.info().ops.includes("info") && engine.info().ops.includes("engine.evaluateMeasurementModel"));
  assert.equal(field(parse(engine.call('{"op":"info"}')), "ok"), true);

  const digest = createHash("sha256").update(wasmBytes).digest("hex");
  assert.throws(() => instantiate(wasmBytes, { expectedSha256: "0".repeat(64) }), (error: unknown) => error instanceof EngineLoadError && error.message.includes(digest));
  assert.equal(instantiate(wasmBytes, { expectedSha256: digest }).call(ABC), HASH_ABC);
  assert.throws(() => instantiate(wasmBytes, { expectedSha256: digest.toUpperCase() }), EngineLoadError);

  const flipped = wasmBytes.slice();
  flipped[flipped.length - 1] = (flipped[flipped.length - 1] ?? 0) ^ 1;
  assert.throws(() => instantiate(flipped), (error: unknown) => error instanceof EngineLoadError && /not the module that was built/.test(error.message), "one flipped bit in the last byte");
  const truncated = wasmBytes.slice(0, wasmBytes.length - 1);
  assert.throws(() => instantiate(truncated), EngineLoadError);
  assert.throws(() => instantiate(new Uint8Array([1, 2, 3])), EngineLoadError);
  assert.throws(() => instantiate(new Uint8Array([1, 2, 3]), { verify: false }), /cannot be compiled/);
  assert.throws(() => instantiate(compiled, { expectedSha256: digest }), /no bytes to check/);
  assert.equal(instantiate(compiled).call(ABC), HASH_ABC, "a compiled module cannot be hashed and is taken as given");
});

test("a request of 5 MB is refused with a typed error, and the next call works", () => {
  const engine = instantiate(wasmBytes);
  assert.equal(DEFAULT_MAX_REQUEST_BYTES, 4 * MiB);
  const text = "x".repeat(5 * MiB);
  const request = JSON.stringify({ op: "stableHash", args: [text] });
  assert.throws(() => engine.call(request), (error: unknown) => error instanceof EngineRequestError && error.reason === "too-large");
  assert.throws(() => engine.callMany([ABC, request]), (error: unknown) => error instanceof EngineRequestError && error.reason === "too-large", "nothing of the batch is run");
  assert.equal(engine.call(ABC), HASH_ABC);

  const wide = instantiate(wasmBytes, { maxRequestBytes: 64 * MiB });
  const answers = wide.callMany([ABC, request, ABC]);
  assert.equal(answers[0], HASH_ABC);
  assert.equal(answers[1], `{"protocolError":"the request is longer than ${4 * MiB} bytes"}`, "the module's own limit, for a host that raised the loader's");
  assert.equal(answers[2], HASH_ABC, "the line after the refused one is answered");
  const garbage = `{"op":"mean","args":[${" ".repeat(5 * MiB)}`;
  assert.match(wide.call(garbage), /^\{"protocolError":"the request is longer/);
});

test("a request at the limit is answered, and the worst shape for memory fits the ceiling", () => {
  const engine = instantiate(wasmBytes);
  const text = "x".repeat(4 * MiB - 100);
  const started = performance.now();
  const response = parse(engine.call(JSON.stringify({ op: "stableHash", args: [text] })));
  console.log(`a ${((4 * MiB - 100) / MiB).toFixed(2)} MiB string, stableHash: ${(performance.now() - started).toFixed(0)} ms`);
  assert.equal(field(response, "value"), createHash("sha256").update(text).digest("hex"));

  const unit = "[".repeat(1100) + "0" + "]".repeat(1100);
  const count = Math.floor((4 * MiB - 100) / (unit.length + 1));
  const nested = `{"op":"canonicalJson","args":[[${Array.from({ length: count }, () => unit).join(",")}]]}`;
  assert.ok(nested.length <= 4 * MiB);
  let memory = 0;
  const probing = instantiate(wasmBytes, {
    observe: (instance, phase) => {
      if (phase === "after-run") memory = instance.buffer.byteLength;
    },
  });
  const nestedResponse = parse(probing.call(nested));
  assert.equal(field(nestedResponse, "ok"), true);
  console.log(`a ${(nested.length / MiB).toFixed(2)} MiB request of ${count} arrays nested 1100 deep: module memory ${(memory / MiB).toFixed(0)} MiB (${(memory / nested.length).toFixed(0)}x the request, ceiling 1024 MiB)`);
  assert.ok(memory < 512 * MiB);
});

test("nesting 10 000 deep is refused at the reader, and the limit is exact", () => {
  const engine = instantiate(wasmBytes);
  for (const text of [
    "[".repeat(10_000),
    `{"op":"canonicalJson","args":[${"[".repeat(10_000)}1${"]".repeat(10_000)}]}`,
    `{"op":"canonicalJson","args":[${'{"a":'.repeat(10_000)}1${"}".repeat(10_000)}]}`,
    "[".repeat(3 * MiB),
  ]) {
    const response = engine.call(text);
    assert.match(response, /^\{"protocolError":"[^"]*nesting too deep/, response.slice(0, 120));
  }
  assert.equal(field(parse(engine.call(canonicalJsonNesting("arrays", MAX_JSON_DEPTH))), "ok"), true);
  assert.match(engine.call(canonicalJsonNesting("arrays", MAX_JSON_DEPTH + 1)), /nesting too deep/);
  assert.equal(engine.call(ABC), HASH_ABC);
});

test("every deepest request of the stack probe is answered by the module", () => {
  const engine = instantiate(wasmBytes);
  for (const request of deepRequests()) {
    const response = parse(engine.call(request.text));
    assert.ok(field(response, "ok") !== undefined || field(response, "unmodelled") !== undefined || field(response, "pending") !== undefined, `${request.name}: ${JSON.stringify(response).slice(0, 100)}`);
  }
});

test("a formula at the nesting limit is parsed, one level past it is an engine error", () => {
  const engine = instantiate(wasmBytes);
  const at = parse(engine.call(formulaNesting("parens", 500)));
  assert.equal(field(at, "ok"), true);
  const past = parse(engine.call(formulaNesting("parens", 501)));
  assert.equal(field(past, "ok"), false);
  assert.equal(field(field(past, "error"), "code"), "ERR_AST_TOO_DEEP");
  for (const path of ["unary", "call"] as const) {
    assert.equal(field(field(parse(engine.call(formulaNesting(path, 501))), "error"), "code"), "ERR_AST_TOO_DEEP", path);
  }
  const beyond = engine.call(formulaNesting("parens", 600).replace('"maxAstDepth":500', '"maxAstDepth":100000'));
  assert.match(beyond, /^\{"unmodelled":/, "a limit that allows more than the port follows is declined, not recursed into");
  const expression = "(".repeat(100_000) + "x" + ")".repeat(100_000);
  const hostile = parse(engine.call(`{"op":"internal.parseFormula","args":[${JSON.stringify(expression)},${WIDE_LIMITS.replace('"maxAstDepth":500', '"maxAstDepth":1000000000')}]}`));
  assert.equal(field(hostile, "ok") === false || field(hostile, "unmodelled") !== undefined, true, JSON.stringify(hostile).slice(0, 200));
  assert.equal(engine.call(ABC), HASH_ABC);
});

test("bytes that are not UTF-8, sent as they are, are a protocol error for their own line only", () => {
  const sequences: Array<[string, number[]]> = [
    ["a stray continuation byte", [0x80]],
    ["0xff 0xfe", [0xff, 0xfe, 0x7b]],
    ["an overlong slash", [...encoder.encode('{"op":"'), 0xc0, 0xaf, 0x22, 0x7d]],
    ["a UTF-8 encoded surrogate", [...encoder.encode('{"op":"'), 0xed, 0xa0, 0x80, 0x22, 0x7d]],
    ["a code point past U+10FFFF", [0xf4, 0x90, 0x80, 0x80]],
    ["a sequence cut at the end", [...encoder.encode('{"op":"stableHash","args":["'), 0xe2, 0x82]],
  ];
  for (const [name, bytes] of sequences) {
    const input = Uint8Array.from([...encoder.encode(`${ABC}\n`), ...bytes, 0x0a, ...encoder.encode(`${ABC}\n`)]);
    assert.deepEqual(lines(runProgram(compiled, input)), [HASH_ABC, NOT_UTF8, HASH_ABC], name);
    const unterminated = Uint8Array.from([...encoder.encode(`${ABC}\n`), ...bytes]);
    assert.deepEqual(lines(runProgram(compiled, unterminated)), [HASH_ABC, NOT_UTF8], `${name}, as the last line without a line end`);
  }
  assert.match(lines(runProgram(compiled, new Uint8Array([0, 0, 0, 0, 0x0a])))[0] ?? "", /^\{"protocolError":/, "NUL bytes");
  const engine = instantiate(wasmBytes);
  assert.equal(engine.call(ABC), HASH_ABC);
});

test("the shapes of input the program defines: empty, no final line end, empty lines, a carriage return", () => {
  const run = (text: string): string[] => lines(runProgram(compiled, encoder.encode(text)));
  assert.deepEqual(run(""), [], "an empty input has no requests");
  assert.deepEqual(run(`${ABC}`), [HASH_ABC], "a last line without its line end is a request");
  assert.deepEqual(run(`${ABC}\n${ABC}`), [HASH_ABC, HASH_ABC]);
  assert.deepEqual(run(`${ABC}\r\n`), [HASH_ABC], "a carriage return is the whitespace of the request");
  const withEmpty = run(`\n${ABC}\n\n`);
  assert.equal(withEmpty.length, 3, "an empty line is a request");
  assert.match(withEmpty[0] ?? "", /^\{"protocolError":/);
  assert.equal(withEmpty[1], HASH_ABC);
  assert.equal(withEmpty[0], withEmpty[2]);
  assert.deepEqual(run("\n"), [withEmpty[0]]);
});

test("short reads and short writes change nothing", () => {
  const requests = [ABC, '{"op":"mean","args":[[1,2,3,4]]}', "{", '{"id":7,"op":"canonicalJson","args":[{"a":[1,2,{"b":null}],"c":"é😀"}]}', canonicalJsonNesting("arrays", 600), '{"op":"info"}'];
  const normal = instantiate(wasmBytes).callMany(requests);
  for (const [read, write] of [[1, 1], [3, 5], [7, 1], [1, 64], [4096, 3]] as const) {
    const engine = instantiate(wasmBytes, { maxBytesPerRead: read, maxBytesPerWrite: write });
    assert.deepEqual(engine.callMany(requests), normal, `${read} bytes a read, ${write} a write`);
  }
  assert.throws(() => instantiate(wasmBytes, { maxBytesPerRead: 0 }), RangeError);
});

test("the module under Node's own WASI host answers the same bytes as under the loader's shim", () => {
  const requests = [ABC, '{"op":"mean","args":[[1,2,3,4]]}', "{", '{"op":"typeAFromRepeatedObservations","args":[[1.1,1.2,1.3,1.25]]}', '{"op":"info"}'];
  const input = `${requests.join("\n")}\n`;
  const directory = mkdtempSync(join(tmpdir(), "calibra-wasi-"));
  try {
    writeFileSync(join(directory, "in"), input);
    const stdin = openSync(join(directory, "in"), "r");
    const stdout = openSync(join(directory, "out"), "w");
    const stderr = openSync(join(directory, "err"), "w");
    const wasi = new WASI({ version: "preview1", args: [], env: {}, stdin, stdout, stderr, returnOnExit: true });
    const imports: WebAssembly.Imports = { [WASI_MODULE_NAME]: Reflect.get(wasi.getImportObject(), WASI_MODULE_NAME) };
    const instance = new WebAssembly.Instance(compiled, imports);
    const code = wasi.start(instance);
    closeSync(stdin);
    closeSync(stdout);
    closeSync(stderr);
    assert.equal(code, 0);
    assert.equal(readFileSync(join(directory, "err"), "utf8"), "", "nothing on standard error");
    assert.deepEqual(lines(readFileSync(join(directory, "out"))), instantiate(wasmBytes).callMany(requests));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

interface Fake {
  readonly imports?: ReadonlyArray<{ module: string; name: string; type: number }>;
  readonly functions: ReadonlyArray<{ type: number; body: number[] }>;
  readonly exports: ReadonlyArray<{ name: string; kind: number; index: number }>;
  readonly data?: ReadonlyArray<{ offset: number; bytes: number[] }>;
}

const TYPES: number[][] = [
  [0x60, 0, 0],
  [0x60, 4, 0x7f, 0x7f, 0x7f, 0x7f, 1, 0x7f],
  [0x60, 1, 0x7f, 0],
  [0x60, 2, 0x7f, 0x7f, 1, 0x7f],
];

function leb(value: number): number[] {
  const out: number[] = [];
  let rest = value;
  do {
    let byte = rest & 0x7f;
    rest >>>= 7;
    if (rest !== 0) byte |= 0x80;
    out.push(byte);
  } while (rest !== 0);
  return out;
}

function signedLeb(value: number): number[] {
  const out: number[] = [];
  let rest = value;
  for (;;) {
    const byte = rest & 0x7f;
    rest >>= 7;
    const done = (rest === 0 && (byte & 0x40) === 0) || (rest === -1 && (byte & 0x40) !== 0);
    out.push(done ? byte : byte | 0x80);
    if (done) return out;
  }
}

function section(id: number, content: number[]): number[] {
  return [id, ...leb(content.length), ...content];
}

function vector(items: number[][]): number[] {
  return [...leb(items.length), ...items.flat()];
}

function name(text: string): number[] {
  const bytes = [...encoder.encode(text)];
  return [...leb(bytes.length), ...bytes];
}

const constant = (value: number): number[] => [0x41, ...signedLeb(value)];
const call = (index: number): number[] => [0x10, ...leb(index)];

function assemble(spec: Fake): Uint8Array<ArrayBuffer> {
  const imports = spec.imports ?? [];
  const bytes = [
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...section(1, vector(TYPES)),
    ...(imports.length === 0 ? [] : section(2, vector(imports.map((entry) => [...name(entry.module), ...name(entry.name), 0, ...leb(entry.type)])))),
    ...section(3, vector(spec.functions.map((entry) => leb(entry.type)))),
    ...section(5, vector([[0, 1]])),
    ...section(7, vector(spec.exports.map((entry) => [...name(entry.name), entry.kind, ...leb(entry.index)]))),
    ...section(10, vector(spec.functions.map((entry) => {
      const inner = [0, ...entry.body, 0x0b];
      return [...leb(inner.length), ...inner];
    }))),
    ...(spec.data === undefined ? [] : section(11, vector(spec.data.map((entry) => [0, ...constant(entry.offset), 0x0b, ...leb(entry.bytes.length), ...entry.bytes])))),
  ];
  return new Uint8Array(bytes);
}

const WASI_IMPORT = "wasi_snapshot_preview1";
const u32 = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];

function echoModule(lengths: number[]): WebAssembly.Module {
  const iovecs = lengths.flatMap((length, index) => [...u32(256 + index * 32), ...u32(length)]);
  const body = [
    ...constant(0), ...constant(64), ...constant(lengths.length), ...constant(40), ...call(0), 0x1a,
    ...constant(1), ...constant(64), ...constant(lengths.length), ...constant(44), ...call(1), 0x1a,
  ];
  return new WebAssembly.Module(
    assemble({
      imports: [{ module: WASI_IMPORT, name: "fd_read", type: 1 }, { module: WASI_IMPORT, name: "fd_write", type: 1 }],
      functions: [{ type: 0, body }],
      exports: [{ name: "memory", kind: 2, index: 0 }, { name: "_start", kind: 0, index: 2 }],
      data: [{ offset: 64, bytes: iovecs }],
    }),
  );
}

test("the shim gathers and scatters any iovec layout: zero-length entries, many entries, more room than input", () => {
  const input = encoder.encode("0123456789abcdefghijklmnopqrstuvwxyz");
  for (const lengths of [[0, 3, 5], [1, 1, 1, 1], [10], [4, 0, 0, 4], [0], [16, 16], [2, 2, 2, 2, 2, 2, 2, 2]]) {
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const output = runProgram(echoModule(lengths), input);
    assert.equal(decoder.decode(output), decoder.decode(input.subarray(0, total)), `iovec lengths ${lengths.join(",")}`);
    const trickled = runProgram(echoModule(lengths), input, { maxBytesPerRead: 2, maxBytesPerWrite: 3 });
    assert.equal(decoder.decode(trickled).length <= total, true);
  }
  assert.equal(decoder.decode(runProgram(echoModule([8, 8]), encoder.encode("abc"))).slice(0, 3), "abc", "less input than room");
});

test("a program that exits non-zero, traps, or recurses without end is an EngineTrapError, and the host goes on", () => {
  const exiting = new WebAssembly.Module(
    assemble({
      imports: [{ module: WASI_IMPORT, name: "proc_exit", type: 2 }],
      functions: [{ type: 0, body: [...constant(3), ...call(0)] }],
      exports: [{ name: "memory", kind: 2, index: 0 }, { name: "_start", kind: 0, index: 1 }],
    }),
  );
  assert.throws(() => runProgram(exiting, new Uint8Array()), (error: unknown) => error instanceof EngineTrapError && /code 3/.test(error.message));
  const exitingCleanly = new WebAssembly.Module(
    assemble({
      imports: [{ module: WASI_IMPORT, name: "proc_exit", type: 2 }],
      functions: [{ type: 0, body: [...constant(0), ...call(0)] }],
      exports: [{ name: "memory", kind: 2, index: 0 }, { name: "_start", kind: 0, index: 1 }],
    }),
  );
  assert.equal(runProgram(exitingCleanly, new Uint8Array()).length, 0, "exit 0 is a normal end");
  const trapping = new WebAssembly.Module(assemble({ functions: [{ type: 0, body: [0x00] }], exports: [{ name: "memory", kind: 2, index: 0 }, { name: "_start", kind: 0, index: 0 }] }));
  assert.throws(() => runProgram(trapping, new Uint8Array()), (error: unknown) => error instanceof EngineTrapError && error.cause instanceof WebAssembly.RuntimeError);
  const recursing = new WebAssembly.Module(
    assemble({
      functions: [{ type: 0, body: call(1) }, { type: 0, body: call(1) }],
      exports: [{ name: "memory", kind: 2, index: 0 }, { name: "_start", kind: 0, index: 0 }],
    }),
  );
  assert.throws(() => runProgram(recursing, new Uint8Array()), (error: unknown) => error instanceof EngineTrapError && error.cause instanceof RangeError, "the host's own stack running out");
  assert.equal(instantiate(wasmBytes).call(ABC), HASH_ABC);
});

test("a module that imports or exports anything else is refused when it is instantiated", () => {
  const start = { type: 0, body: [] as number[] };
  const memory = { name: "memory", kind: 2, index: 0 };
  const refused = (spec: Fake, pattern: RegExp): void => {
    assert.throws(() => instantiate(assemble(spec), { verify: false }), (error: unknown) => error instanceof EngineLoadError && pattern.test(error.message));
  };
  refused({ imports: [{ module: WASI_IMPORT, name: "args_get", type: 3 }], functions: [start], exports: [memory, { name: "_start", kind: 0, index: 1 }] }, /imports wasi_snapshot_preview1\.args_get/);
  refused({ imports: [{ module: "env", name: "fd_write", type: 1 }], functions: [start], exports: [memory, { name: "_start", kind: 0, index: 1 }] }, /imports env\.fd_write/);
  refused({ functions: [start], exports: [memory, { name: "_start", kind: 0, index: 0 }, { name: "alloc", kind: 0, index: 0 }] }, /exports alloc/);
  refused({ functions: [start], exports: [memory] }, /no _start/);
  refused({ functions: [start], exports: [{ name: "_start", kind: 0, index: 0 }] }, /no memory/);
});

test("responses are read strictly: UTF-8, a line end, and one line per request", () => {
  assert.deepEqual(decodeResponses(encoder.encode("a\nb\n"), 2), ["a", "b"]);
  assert.deepEqual(decodeResponses(new Uint8Array(), 0), []);
  assert.throws(() => decodeResponses(new Uint8Array([0x61, 0xff, 0x0a]), 1), (error: unknown) => error instanceof EngineResponseError && /not UTF-8/.test(error.message));
  assert.throws(() => decodeResponses(new Uint8Array([0xed, 0xa0, 0x80, 0x0a]), 1), EngineResponseError, "an encoded surrogate");
  assert.throws(() => decodeResponses(encoder.encode("a\nb"), 2), /does not end/);
  assert.throws(() => decodeResponses(new Uint8Array(), 1), /does not end/);
  assert.throws(() => decodeResponses(encoder.encode("a\n"), 2), /answered 1 lines to 2 requests/);
  assert.throws(() => decodeResponses(encoder.encode("a\nb\nc\n"), 2), /answered 3 lines to 2 requests/);
  assert.throws(() => decodeResponses(encoder.encode("a\n"), 0), EngineResponseError);
  assert.deepEqual(decodeResponses(encoder.encode("\n"), 1), [""], "an empty response line is still a line");
});

test("a request with a lone surrogate or a line break, or that is not a string, never reaches the module", () => {
  const engine = instantiate(wasmBytes);
  for (const text of ["\ud800", "\udc00", 'x\ud83d"', "\ude00\ud83d", `{"op":"stableHash","args":["a\ud800b"]}`]) {
    assert.throws(() => engine.call(text), (error: unknown) => error instanceof EngineRequestError && error.reason === "lone-surrogate");
  }
  for (const text of ['{"op":\n"mean"}', "\n", `${ABC}\n${ABC}`]) {
    assert.throws(() => engine.call(text), (error: unknown) => error instanceof EngineRequestError && error.reason === "line-break");
  }
  assert.equal(engine.call(`{"op":"stableHash","args":["😀"]}`), `{"ok":true,"value":"${createHash("sha256").update("😀").digest("hex")}"}`);
  assert.equal(engine.call('{"op":"stableHash","args":["a\\nb"]}').slice(0, 10), '{"ok":true', "a line feed escaped inside the JSON is not a line break");
  assert.match(engine.call('{"op":"stableHash","args":["a\\ud800b"]}'), /^\{"protocolError":/, "a lone surrogate written as an escape is refused by the engine, not the loader");
  assert.throws(() => engine.call(Object(1)), (error: unknown) => error instanceof EngineRequestError && error.reason === "not-a-string");
  // @ts-expect-error a number is not a request text
  assert.throws(() => engine.callMany([ABC, 1]), (error: unknown) => error instanceof EngineRequestError && error.reason === "not-a-string");
  assert.deepEqual(engine.callMany([]), []);
  assert.equal(engine.call(""), engine.callMany([""])[0]);
  assert.match(engine.call(""), /^\{"protocolError":/);
  assert.equal(engine.call(ABC), HASH_ABC);
});

test("maxRequestBytes keeps a large request from the module", () => {
  const engine = instantiate(wasmBytes, { maxRequestBytes: 1000 });
  assert.equal(field(parse(engine.call('{"op":"mean","args":[[1,2]]}')), "value"), 1.5);
  assert.throws(() => engine.call(`{"op":"stableHash","args":["${"€".repeat(400)}"]}`), (error: unknown) => error instanceof EngineRequestError && error.reason === "too-large");
  assert.equal(engine.call(`{"op":"stableHash","args":["${"€".repeat(300)}"]}`).slice(0, 10), '{"ok":true');
  assert.throws(() => instantiate(wasmBytes, { maxRequestBytes: -1 }), RangeError);
});

function buildVariant(flags: string[]): Uint8Array | undefined {
  const cargo = spawnSync("cargo", ["--version"], { stdio: "ignore", cwd: rustDir });
  if (cargo.status !== 0) return undefined;
  const out = mkdtempSync(join(tmpdir(), "calibra-variant-"));
  try {
    const build = spawnSync("node", [join(rustDir, "build-wasm.mjs"), "--no-bytes", "--out-dir", out, ...flags, ...(process.env.CALIBRA_WASM_FEATURES?.split(" ").filter(Boolean) ?? [])], { cwd: rustDir, encoding: "utf8" });
    if (build.status !== 0) throw new Error(`the variant build failed: ${build.stderr.slice(-800)}`);
    return new Uint8Array(readFileSync(join(out, "calibra_math_engine.wasm")));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

test("a request that needs more than the memory ceiling traps inside the module, and the next call works", (t) => {
  const bytes = buildVariant(["--max-memory", String(32 * MiB)]);
  if (bytes === undefined) {
    t.skip("no cargo on this machine: the small-ceiling module cannot be built");
    return;
  }
  const engine = instantiate(bytes, { verify: false, maxRequestBytes: 64 * MiB });
  assert.equal(engine.call(ABC), HASH_ABC);
  const heavy = `{"op":"canonicalJson","args":[[${Array.from({ length: 200_000 }, () => "[[[0]]]").join(",")}]]}`;
  let memory = 0;
  const observed = instantiate(bytes, {
    verify: false,
    observe: (instance, phase) => {
      if (phase === "after-run") memory = instance.buffer.byteLength;
    },
  });
  assert.throws(() => observed.call(heavy), (error: unknown) => error instanceof EngineTrapError && error.cause instanceof WebAssembly.RuntimeError && /unreachable/.test(String(error.cause)));
  assert.ok(memory <= 32 * MiB, `the instance grew to ${memory} bytes, past its ceiling`);
  console.log(`a ${(heavy.length / MiB).toFixed(1)} MiB request against a 32 MiB ceiling: the module aborted at ${(memory / MiB).toFixed(0)} MiB, the loader threw EngineTrapError`);
  assert.throws(() => engine.callMany([ABC, heavy, ABC]), EngineTrapError, "no partial answer is a result");
  assert.equal(engine.call(ABC), HASH_ABC);
  const fresh = instantiate(bytes, { verify: false }).call('{"op":"engine.evaluateFormula","args":["a + b",{"a":"1","b":"2"}]}');
  assert.equal(engine.call('{"op":"engine.evaluateFormula","args":["a + b",{"a":"1","b":"2"}]}'), fresh, "the engine after a trap answers as a new one does");
});

test("a stack too small for the deepest request traps, and the loader says so", (t) => {
  const bytes = buildVariant(["--stack-size", "65536"]);
  if (bytes === undefined) {
    t.skip("no cargo on this machine: the small-stack module cannot be built");
    return;
  }
  const small = instantiate(bytes, { verify: false });
  assert.equal(field(parse(small.call('{"op":"mean","args":[[1,2]]}')), "value"), 1.5, "a shallow request is fine on a 64 KiB stack");
  const deepest = canonicalJsonNesting("alternating", MAX_JSON_DEPTH);
  assert.throws(() => small.call(deepest), (error: unknown) => error instanceof EngineTrapError && /memory access out of bounds|unreachable|RuntimeError/i.test(String(error.cause)), "64 KiB of stack cannot hold the deepest request");
  assert.equal(field(parse(small.call('{"op":"mean","args":[[1,2]]}')), "value"), 1.5, "the next call, in a new instance, is fine");
  console.log("64 KiB stack, deepest request: trapped as expected, the next call works");
});

test("running out of the host's own stack inside the module is a trap too", () => {
  const script = `
    import { readFileSync } from "node:fs";
    import { instantiate, EngineTrapError } from ${JSON.stringify(join(here, "engine.ts"))};
    import { canonicalJsonNesting } from ${JSON.stringify(join(here, "deep-requests.ts"))};
    const engine = instantiate(new Uint8Array(readFileSync(${JSON.stringify(wasmPath)})));
    let outcome = "no error";
    try { engine.call(canonicalJsonNesting("arrays", 1200)); } catch (error) { outcome = (error instanceof EngineTrapError ? "EngineTrapError: " : "other: ") + String(error.cause ?? error); }
    let next = "no answer";
    try { next = engine.call('{"op":"mean","args":[[1,2]]}'); } catch (error) { next = "threw " + String(error); }
    console.log(JSON.stringify({ outcome, next }));
  `;
  let seen: { outcome: string; next: string } | undefined;
  for (const kib of [120, 150, 180, 220]) {
    const child = spawnSync(process.execPath, [`--stack-size=${kib}`, "--input-type=module", "-e", script], { encoding: "utf8" });
    const line = child.stdout.trim().split("\n").at(-1);
    if (child.status !== 0 || line === undefined) continue;
    const parsed: unknown = JSON.parse(line);
    if (String(field(parsed, "outcome")).startsWith("EngineTrapError")) {
      seen = { outcome: String(field(parsed, "outcome")), next: String(field(parsed, "next")) };
      console.log(`node --stack-size=${kib}: ${seen.outcome}`);
      break;
    }
  }
  assert.ok(seen !== undefined, "no host stack size in 120-220 KiB made the deepest request overflow it");
  assert.match(seen.outcome, /RangeError/);
});

test("100 000 calls in a row leave nothing grown on the host", () => {
  const gc: () => void = runInNewContext((setFlagsFromString("--expose-gc"), "gc"));
  const settle = (): NodeJS.MemoryUsage => {
    gc();
    gc();
    return process.memoryUsage();
  };
  const engine = instantiate(wasmBytes);
  const requests = [
    ABC,
    '{"op":"mean","args":[[1,2,3,4]]}',
    '{"id":7,"op":"canonicalJson","args":[{"a":[1,2,{"b":null}],"c":"d"}]}',
    '{"op":"stableHash","args":[1]}',
    "{",
    `{"op":"internal.parseFormula","args":["a*(b+c)/d",${WIDE_LIMITS}]}`,
    '{"op":"typeAFromRepeatedObservations","args":[[1.1,1.2,1.3,1.25]]}',
  ];
  for (let index = 0; index < 5000; index += 1) engine.call(requests[index % requests.length] ?? "");
  const warm = settle();
  const started = performance.now();
  for (let index = 0; index < 100_000; index += 1) {
    const response = engine.call(requests[index % requests.length] ?? "");
    if (index === 0) assert.equal(response, HASH_ABC);
  }
  const elapsed = performance.now() - started;
  const after = settle();
  const growth = (key: keyof NodeJS.MemoryUsage): number => after[key] - warm[key];
  console.log(
    `100000 calls in ${elapsed.toFixed(0)} ms (${Math.round(100_000 / (elapsed / 1000))}/s); growth after a collection, from 5000 calls to 105000: heap ${growth("heapUsed")} B, external ${growth("external")} B, arrayBuffers ${growth("arrayBuffers")} B, rss ${(growth("rss") / MiB).toFixed(1)} MiB`,
  );
  assert.ok(Math.abs(growth("heapUsed")) < 4 * MiB, "the JavaScript heap grew");
  assert.ok(growth("external") < 1 * MiB, "external memory grew");
  assert.ok(growth("arrayBuffers") < 1 * MiB, "array buffers (the instances' memories) grew");
  assert.ok(growth("rss") < 64 * MiB, "the resident set grew");
});

test("the build record next to the module says what the module is", () => {
  const record: unknown = JSON.parse(readFileSync(join(here, "calibra_math_engine.build.json"), "utf8"));
  assert.equal(field(record, "sha256"), createHash("sha256").update(wasmBytes).digest("hex"));
  assert.equal(field(record, "bytes"), wasmBytes.length);
  assert.equal(readFileSync(join(here, "calibra_math_engine.wasm.sha256"), "utf8").split(/\s+/)[0], field(record, "sha256"));
  assert.ok(existsSync(join(here, "digest.generated.ts")));
  assert.match(readFileSync(join(here, "digest.generated.ts"), "utf8"), new RegExp(String(field(record, "sha256"))));
  const memory = field(record, "memory");
  assert.equal(field(memory, "maximumPages"), 16384, "the 1 GiB ceiling of rust/.cargo/config.toml");
  const initialPages = Number(field(memory, "initialPages"));
  assert.ok(initialPages >= 16 && initialPages <= 20, `${initialPages} initial pages: the stack, the data and the first heap pages`);
  assert.equal(field(record, "stackBytes"), 1024 * 1024);
});
