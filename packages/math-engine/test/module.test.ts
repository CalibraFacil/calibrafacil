// The module as a program, under the client's WASI shim: the framing of its
// input and output (PROTOCOL.md section 1) with bytes no typed request can
// carry, reads and writes cut short, the same answers under Node's own WASI
// host, the shim's gathering and scattering of any iovec layout, a program that
// exits, traps or recurses without end, and the build record committed next to
// the module.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { forbiddenFeatures } from "../rust/wasm-features.mjs";
import { MathEngineTrapError } from "../src/errors.ts";
import { defaultModuleUrl, PINNED_MODULE_SHA256 } from "../src/index.ts";
import { EXPORTED, IMPORTED, joinRequests, runProgram, splitResponses, WASI } from "../src/wasi.ts";
import { runtimeName, testModule } from "./support/engine.ts";

const here = dirname(fileURLToPath(import.meta.url));
const wasmBytes = new Uint8Array(readFileSync(testModule().path ?? defaultModuleUrl()));
const compiled = new WebAssembly.Module(wasmBytes);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const QUANTILE = '{"op":"statistics.normalQuantile","input":{"cumulativeProbability":"0.975"}}';

function lines(output: Uint8Array): string[] {
  const text = decoder.decode(output);
  return text === "" ? [] : text.slice(0, -1).split("\n");
}

function run(input: Uint8Array | string, options: { maxBytesPerRead?: number; maxBytesPerWrite?: number } = {}): string[] {
  return lines(runProgram(compiled, typeof input === "string" ? encoder.encode(input) : input, options));
}

function code(response: string | undefined): string | undefined {
  return /"code":"([A-Z_0-9]+)"/.exec(response ?? "")?.[1];
}

const ANSWER = run(`${QUANTILE}\n`)[0] ?? "";

test("the framing the program defines: empty input, no final line end, empty lines, a carriage return", () => {
  assert.match(ANSWER, /^\{"ok":true/);
  assert.deepEqual(run(""), [], "an empty input has no requests");
  assert.deepEqual(run(QUANTILE), [ANSWER], "a last line without its line end is a request");
  assert.deepEqual(run(`${QUANTILE}\n${QUANTILE}`), [ANSWER, ANSWER]);
  assert.deepEqual(run(`${QUANTILE}\r\n`), [ANSWER], "a carriage return is whitespace of the request");
  const withEmpty = run(`\n${QUANTILE}\n\n`);
  assert.equal(withEmpty.length, 3, "an empty line is a request");
  assert.equal(code(withEmpty[0]), "ERR_JSON_SYNTAX");
  assert.equal(withEmpty[1], ANSWER);
  assert.equal(withEmpty[0], withEmpty[2]);
  assert.deepEqual(run("\n"), [withEmpty[0]]);
});

test("bytes that are not UTF-8 are answered by the request layer, on their own line only", () => {
  const cases: [string, number[]][] = [
    ["an overlong encoding in a string", [...encoder.encode('{"op":"'), 0xc0, 0xaf, ...encoder.encode('"}')]],
    ["an encoded surrogate in a string", [...encoder.encode('{"op":"'), 0xed, 0xa0, 0x80, ...encoder.encode('"}')]],
    ["a truncated sequence in a string", [...encoder.encode('{"op":"'), 0xe2, 0x82, ...encoder.encode('"}')]],
    ["bytes outside any string", [0xff, 0xfe, 0x7b]],
    ["NUL bytes", [0, 0, 0, 0]],
  ];
  for (const [name, bytes] of cases) {
    const input = Uint8Array.from([...encoder.encode(`${QUANTILE}\n`), ...bytes, 0x0a, ...encoder.encode(`${QUANTILE}\n`)]);
    const answers = run(input);
    assert.equal(answers.length, 3, name);
    assert.equal(answers[0], ANSWER, name);
    assert.match(answers[1] ?? "", /^\{"ok":false/, name);
    assert.equal(answers[2], ANSWER, `${name}: the next line`);
    const unterminated = Uint8Array.from([...encoder.encode(`${QUANTILE}\n`), ...bytes]);
    assert.equal(run(unterminated)[1], answers[1], `${name}, as the last line without a line end`);
  }
  assert.equal(code(run(Uint8Array.from(cases[0]?.[1] ?? []))[0]), "ERR_INVALID_UTF8");
});

test("short reads and short writes change nothing", () => {
  const requests = [QUANTILE, '{"op":"formula.evaluate","input":{"formula":"x * 2 + 1","values":{"x":"0.5"}}}', "{", '{"op":"info"}', `{"op":"formula.check","input":{"formula":"${"x + ".repeat(200)}x"}}`];
  const input = joinRequests(requests.map((request) => encoder.encode(request)));
  const normal = splitResponses(runProgram(compiled, input), requests.length);
  for (const [read, write] of [[1, 1], [3, 5], [7, 1], [1, 64], [4096, 3]] as const) {
    assert.deepEqual(splitResponses(runProgram(compiled, input, { maxBytesPerRead: read, maxBytesPerWrite: write }), requests.length), normal, `${read} bytes a read, ${write} a write`);
  }
});

test("the module under Node's own WASI host answers the same bytes as under the client's shim", { skip: runtimeName() !== "node" }, async () => {
  const { WASI: NodeWasi } = await import("node:wasi");
  const requests = [QUANTILE, '{"op":"uncertainty.typeA","input":{"observations":["1.1","1.2","1.3","1.25"]}}', "{", '{"op":"info"}'];
  const input = `${requests.join("\n")}\n`;
  const directory = mkdtempSync(join(tmpdir(), "calibra-wasi-"));
  try {
    writeFileSync(join(directory, "in"), input);
    const stdin = openSync(join(directory, "in"), "r");
    const stdout = openSync(join(directory, "out"), "w");
    const stderr = openSync(join(directory, "err"), "w");
    const wasi = new NodeWasi({ version: "preview1", args: [], env: {}, stdin, stdout, stderr, returnOnExit: true });
    const imports: WebAssembly.Imports = { [WASI]: Reflect.get(wasi.getImportObject(), WASI) };
    const instance = new WebAssembly.Instance(compiled, imports);
    const exitCode = wasi.start(instance);
    closeSync(stdin);
    closeSync(stdout);
    closeSync(stderr);
    assert.equal(exitCode, 0);
    assert.equal(readFileSync(join(directory, "err"), "utf8"), "", "nothing on standard error");
    assert.deepEqual(lines(readFileSync(join(directory, "out"))), run(input));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

interface Fake {
  readonly imports?: readonly { module: string; name: string; type: number }[];
  readonly functions: readonly { type: number; body: number[] }[];
  readonly exports: readonly { name: string; kind: number; index: number }[];
  readonly data?: readonly { offset: number; bytes: number[] }[];
}

const TYPES: number[][] = [
  [0x60, 0, 0],
  [0x60, 4, 0x7f, 0x7f, 0x7f, 0x7f, 1, 0x7f],
  [0x60, 1, 0x7f, 0],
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
const u32 = (value: number): number[] => [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];

function assemble(spec: Fake): WebAssembly.Module {
  const imports = spec.imports ?? [];
  const bytes = [
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...section(1, vector(TYPES)),
    ...(imports.length === 0 ? [] : section(2, vector(imports.map((entry) => [...name(entry.module), ...name(entry.name), 0, ...leb(entry.type)])))),
    ...section(3, vector(spec.functions.map((entry) => leb(entry.type)))),
    ...section(5, vector([[0, 1]])),
    ...section(7, vector(spec.exports.map((entry) => [...name(entry.name), entry.kind, ...leb(entry.index)]))),
    ...section(
      10,
      vector(
        spec.functions.map((entry) => {
          const inner = [0, ...entry.body, 0x0b];
          return [...leb(inner.length), ...inner];
        }),
      ),
    ),
    ...(spec.data === undefined ? [] : section(11, vector(spec.data.map((entry) => [0, ...constant(entry.offset), 0x0b, ...leb(entry.bytes.length), ...entry.bytes])))),
  ];
  return new WebAssembly.Module(new Uint8Array(bytes));
}

/** A program that reads into the buffers of an iovec array of the given lengths and writes the same iovecs back. */
function echoModule(lengths: number[]): WebAssembly.Module {
  const iovecs = lengths.flatMap((length, index) => [...u32(256 + index * 32), ...u32(length)]);
  const body = [
    ...constant(0), ...constant(64), ...constant(lengths.length), ...constant(40), ...call(0), 0x1a,
    ...constant(1), ...constant(64), ...constant(lengths.length), ...constant(44), ...call(1), 0x1a,
  ];
  return assemble({
    imports: [
      { module: WASI, name: "fd_read", type: 1 },
      { module: WASI, name: "fd_write", type: 1 },
    ],
    functions: [{ type: 0, body }],
    exports: [
      { name: "memory", kind: 2, index: 0 },
      { name: "_start", kind: 0, index: 2 },
    ],
    data: [{ offset: 64, bytes: iovecs }],
  });
}

test("the shim gathers and scatters any iovec layout: zero-length entries, many entries, more room than input", () => {
  const input = encoder.encode("0123456789abcdefghijklmnopqrstuvwxyz");
  for (const lengths of [[0, 3, 5], [1, 1, 1, 1], [10], [4, 0, 0, 4], [0], [16, 16], [2, 2, 2, 2, 2, 2, 2, 2]]) {
    const total = lengths.reduce((sum, length) => sum + length, 0);
    assert.equal(decoder.decode(runProgram(echoModule(lengths), input)), decoder.decode(input.subarray(0, total)), `iovec lengths ${lengths.join(",")}`);
    assert.ok(runProgram(echoModule(lengths), input, { maxBytesPerRead: 2, maxBytesPerWrite: 3 }).length <= total);
  }
  assert.equal(decoder.decode(runProgram(echoModule([8, 8]), encoder.encode("abc"))).slice(0, 3), "abc", "less input than room");
});

test("a program that exits non-zero, traps, or recurses without end is a MathEngineTrapError, and the next run is unaffected", () => {
  const exiting = (exitCode: number): WebAssembly.Module =>
    assemble({
      imports: [{ module: WASI, name: "proc_exit", type: 2 }],
      functions: [{ type: 0, body: [...constant(exitCode), ...call(0)] }],
      exports: [
        { name: "memory", kind: 2, index: 0 },
        { name: "_start", kind: 0, index: 1 },
      ],
    });
  assert.throws(() => runProgram(exiting(3), new Uint8Array()), (error: unknown) => error instanceof MathEngineTrapError && /code 3/.test(error.message));
  assert.equal(runProgram(exiting(0), new Uint8Array()).length, 0, "exit 0 is a normal end");
  const trapping = assemble({
    functions: [{ type: 0, body: [0x00] }],
    exports: [
      { name: "memory", kind: 2, index: 0 },
      { name: "_start", kind: 0, index: 0 },
    ],
  });
  assert.throws(() => runProgram(trapping, new Uint8Array()), (error: unknown) => error instanceof MathEngineTrapError && error.cause instanceof WebAssembly.RuntimeError);
  const recursing = assemble({
    functions: [
      { type: 0, body: call(1) },
      { type: 0, body: call(1) },
    ],
    exports: [
      { name: "memory", kind: 2, index: 0 },
      { name: "_start", kind: 0, index: 0 },
    ],
  });
  assert.throws(() => runProgram(recursing, new Uint8Array()), (error: unknown) => error instanceof MathEngineTrapError && error.cause instanceof RangeError, "the host's own stack running out");
  assert.deepEqual(run(`${QUANTILE}\n`), [ANSWER]);
});

test("the output is read strictly: UTF-8, a line end, and one line per request", () => {
  assert.deepEqual(splitResponses(encoder.encode("a\nb\n"), 2), ["a", "b"]);
  assert.deepEqual(splitResponses(new Uint8Array(), 0), []);
  assert.deepEqual(splitResponses(encoder.encode("\n"), 1), [""], "an empty response line is still a line");
  const refused: [string, Uint8Array, number][] = [
    ["not UTF-8", new Uint8Array([0x61, 0xff, 0x0a]), 1],
    ["an encoded surrogate", new Uint8Array([0xed, 0xa0, 0x80, 0x0a]), 1],
    ["no final line end", encoder.encode("a\nb"), 2],
    ["nothing for a request", new Uint8Array(), 1],
    ["too few lines", encoder.encode("a\n"), 2],
    ["too many lines", encoder.encode("a\nb\nc\n"), 2],
    ["an answer to no request", encoder.encode("a\n"), 0],
  ];
  for (const [label, output, count] of refused) assert.throws(() => splitResponses(output, count), MathEngineTrapError, label);
});

test("the build record next to the module says what the module is", () => {
  const wasmDir = join(here, "..", "wasm");
  const committed = new Uint8Array(readFileSync(join(wasmDir, "calibra_math_engine.wasm")));
  const digest = createHash("sha256").update(committed).digest("hex");
  const record: unknown = JSON.parse(readFileSync(join(wasmDir, "calibra_math_engine.build.json"), "utf8"));
  const field = (value: unknown, key: string): unknown => (typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined);
  assert.equal(field(record, "sha256"), digest);
  assert.equal(field(record, "bytes"), committed.length);
  assert.equal(readFileSync(join(wasmDir, "calibra_math_engine.wasm.sha256"), "utf8").split(/\s+/)[0], digest);
  assert.equal(PINNED_MODULE_SHA256, digest, "the client's pinned digest is the committed module's");
  assert.deepEqual(field(record, "imports"), IMPORTED.map((entry) => `${WASI}.${entry}`).sort());
  assert.deepEqual(field(record, "exports"), [...EXPORTED].sort());
  assert.equal(field(field(record, "memory"), "maximumPages"), 16384, "the 1 GiB ceiling of rust/.cargo/config.toml");
  assert.equal(field(record, "stackBytes"), 1024 * 1024);
  const module = new WebAssembly.Module(committed);
  assert.deepEqual(WebAssembly.Module.imports(module).map((entry) => `${entry.module}.${entry.name}`).sort(), field(record, "imports"));
  assert.deepEqual(WebAssembly.Module.exports(module).map((entry) => entry.name).sort(), field(record, "exports"));
});

test("the pinned module uses no WebAssembly feature beyond the engine's set, and the scan sees each one", () => {
  const committed = new Uint8Array(readFileSync(join(here, "..", "wasm", "calibra_math_engine.wasm")));
  assert.deepEqual(forbiddenFeatures(committed), []);
  const header = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
  const oneFunction = (body: number[]): Uint8Array<ArrayBuffer> =>
    new Uint8Array([...header, 1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0, 10, body.length + 2, 1, body.length, ...body]);
  const f64 = [0x44, 0, 0, 0, 0, 0, 0, 0xf0, 0x3f];
  const cases: Array<[string, number[], string[]]> = [
    ["the allowed set: sign extension, saturating conversion", [0, 0x42, 5, 0xc4, 0x1a, ...f64, 0xfc, 6, 0x1a, 0x0b], []],
    ["f64.min", [0, ...f64, ...f64, 0xa4, 0x1a, 0x0b], ["minMax"]],
    ["f32.const", [0, 0x43, 0, 0, 0x80, 0x3f, 0x1a, 0x0b], ["f32"]],
    ["v128.const", [0, 0xfd, 0x0c, ...new Array<number>(16).fill(0), 0x1a, 0x0b], ["simd"]],
    ["atomic.fence", [0, 0xfe, 0x03, 0x00, 0x0b], ["threads"]],
    ["return_call", [0, 0x12, 0x00, 0x0b], ["tailCalls"]],
  ];
  for (const [name, body, features] of cases) {
    const bytes = oneFunction(body);
    assert.ok(WebAssembly.validate(bytes), `${name}: the crafted module is valid`);
    assert.deepEqual(
      forbiddenFeatures(bytes).map(([feature]) => feature),
      features,
      name,
    );
  }
});
