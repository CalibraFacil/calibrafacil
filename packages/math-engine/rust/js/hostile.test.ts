// What the module and its loader do with input nobody should send: a request of
// 5 MB, nesting 10 000 deep, bytes that are not UTF-8 written straight into
// memory, pointers the module never handed out, 100 000 calls in a row, and
// the traps. Run under Node (the runner of the test files is node:test):
//
//   node --test rust/js/hostile.test.ts
//
// The module is js/calibra_math_engine.wasm: build it first (pnpm wasm:build).
// The numbers a reader wants (memory before and after, times) are printed.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { EngineRequestError, EngineTrapError, instantiate } from "./engine.ts";
import { MAX_JSON_DEPTH, WIDE_LIMITS, canonicalJsonNesting, deepRequests, formulaNesting } from "./deep-requests.ts";

const here = dirname(fileURLToPath(import.meta.url));
const wasmPath = join(here, "calibra_math_engine.wasm");
const wasmBytes = new Uint8Array(readFileSync(wasmPath));
const MiB = 1024 * 1024;

function parse(text: string): unknown {
  return JSON.parse(text);
}

function field(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, name) : undefined;
}

test("a request of 5 MB is answered, and the answer is the right one", () => {
  const engine = instantiate(wasmBytes);
  const before = engine.memoryBytes();

  const text = "x".repeat(5 * MiB);
  const started = performance.now();
  const response = parse(engine.call(JSON.stringify({ op: "stableHash", args: [text] })));
  const elapsed = performance.now() - started;
  assert.equal(field(response, "value"), createHash("sha256").update(text).digest("hex"));
  console.log(`5 MiB ASCII string, stableHash: ${elapsed.toFixed(0)} ms, memory ${(before / MiB).toFixed(1)} -> ${(engine.memoryBytes() / MiB).toFixed(1)} MiB`);

  const wide = "€".repeat(1_800_000);
  assert.equal(field(parse(engine.call(JSON.stringify({ op: "stableHash", args: [wide] }))), "value"), createHash("sha256").update(wide).digest("hex"));

  const numbers = `{"op":"mean","args":[[${Array.from({ length: 2_500_000 }, () => "1").join(",")}]]}`;
  const afterNumbers = parse(engine.call(numbers));
  assert.equal(field(afterNumbers, "ok"), true);
  assert.equal(field(afterNumbers, "value"), 1);
  console.log(`${(numbers.length / MiB).toFixed(1)} MiB array of 2.5 million numbers, mean: memory now ${(engine.memoryBytes() / MiB).toFixed(1)} MiB (${(engine.memoryBytes() / numbers.length).toFixed(0)}x the request)`);

  const garbage = `{"op":"mean","args":[${" ".repeat(5 * MiB)}`;
  assert.match(engine.call(garbage), /^\{"protocolError":/);
  assert.equal(engine.alive, true);
  assert.equal(field(parse(engine.call('{"op":"mean","args":[[1,2]]}')), "value"), 1.5);
});

test("nesting 10 000 deep is refused at the reader, and the limit is exact", () => {
  const engine = instantiate(wasmBytes);
  for (const text of [
    "[".repeat(10_000),
    `{"op":"canonicalJson","args":[${"[".repeat(10_000)}1${"]".repeat(10_000)}]}`,
    `{"op":"canonicalJson","args":[${'{"a":'.repeat(10_000)}1${"}".repeat(10_000)}]}`,
    "[".repeat(5 * MiB),
  ]) {
    const response = engine.call(text);
    assert.match(response, /^\{"protocolError":"[^"]*nesting too deep/, response.slice(0, 120));
  }
  assert.equal(field(parse(engine.call(canonicalJsonNesting("arrays", MAX_JSON_DEPTH))), "ok"), true);
  assert.match(engine.call(canonicalJsonNesting("arrays", MAX_JSON_DEPTH + 1)), /nesting too deep/);
  assert.equal(engine.alive, true);
});

test("every deepest request of the stack probe is answered by the module", () => {
  const engine = instantiate(wasmBytes);
  for (const request of deepRequests()) {
    const response = parse(engine.call(request.text));
    assert.ok(field(response, "ok") !== undefined || field(response, "unmodelled") !== undefined || field(response, "pending") !== undefined, `${request.name}: ${JSON.stringify(response).slice(0, 100)}`);
  }
  assert.equal(engine.alive, true);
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
  assert.equal(engine.alive, true);
});

interface Raw {
  readonly memory: WebAssembly.Memory;
  alloc(length: number): number;
  dealloc(address: number, length: number): number;
  call(address: number, length: number): { address: number; length: number } | undefined;
}

function raw(): Raw {
  const instance = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), {});
  const memory = instance.exports.memory;
  if (!(memory instanceof WebAssembly.Memory)) throw new Error("no memory");
  const fn = (name: string): ((...args: number[]) => unknown) => {
    const value = instance.exports[name];
    if (typeof value !== "function") throw new Error(`no ${name}`);
    return (...args) => value(...args);
  };
  const alloc = fn("alloc");
  const dealloc = fn("dealloc");
  const call = fn("call");
  const number = (value: unknown): number => {
    assert.equal(typeof value, "number");
    return Number(value) >>> 0;
  };
  return {
    memory,
    alloc: (length) => number(alloc(length)),
    dealloc: (address, length) => number(dealloc(address, length)),
    call: (address, length) => {
      const packed = call(address, length);
      assert.equal(typeof packed, "bigint");
      const value = BigInt.asUintN(64, typeof packed === "bigint" ? packed : 0n);
      return value === 0n ? undefined : { address: Number(value >> 32n), length: Number(value & 0xffff_ffffn) };
    },
  };
}

function textOf(module: Raw, buffer: { address: number; length: number } | undefined): string {
  assert.ok(buffer !== undefined, "the call was refused");
  const text = new TextDecoder().decode(new Uint8Array(module.memory.buffer, buffer.address, buffer.length));
  assert.equal(module.dealloc(buffer.address, buffer.length), 1);
  return text;
}

test("bytes that are not UTF-8, written straight into memory, are a protocol error", () => {
  const module = raw();
  const sequences: Array<[string, number[]]> = [
    ["a stray continuation byte", [0x80]],
    ["0xff 0xfe", [0xff, 0xfe, 0x7b]],
    ["an overlong slash", [...new TextEncoder().encode('{"op":"'), 0xc0, 0xaf, 0x22, 0x7d]],
    ["a UTF-8 encoded surrogate", [...new TextEncoder().encode('{"op":"'), 0xed, 0xa0, 0x80, 0x22, 0x7d]],
    ["a code point past U+10FFFF", [0xf4, 0x90, 0x80, 0x80]],
    ["a sequence cut at the end", [...new TextEncoder().encode('{"op":"stableHash","args":["'), 0xe2, 0x82]],
    ["NUL bytes", [0, 0, 0, 0]],
  ];
  for (const [name, bytes] of sequences) {
    const address = module.alloc(bytes.length);
    assert.notEqual(address, 0);
    new Uint8Array(module.memory.buffer, address, bytes.length).set(bytes);
    const response = textOf(module, module.call(address, bytes.length));
    if (name === "NUL bytes") assert.match(response, /^\{"protocolError":/, name);
    else assert.equal(response, '{"protocolError":"the request is not UTF-8"}', name);
    assert.equal(module.dealloc(address, bytes.length), 1);
  }
});

test("pointers and lengths the module never handed out are refused, and nothing is freed or read", () => {
  const module = raw();
  const address = module.alloc(16);
  new Uint8Array(module.memory.buffer, address, 16).set(new TextEncoder().encode('{"op":"mean"}   '));
  const size = module.memory.buffer.byteLength;
  assert.equal(module.call(0, 16), undefined, "address 0");
  assert.equal(module.call(address + 1, 16), undefined, "a range that runs past the buffer");
  assert.equal(module.call(address, 17), undefined, "a length past the buffer");
  assert.equal(module.call(address, 0xffff_ffff), undefined, "a length of 4 GiB");
  assert.equal(module.call(size - 8, 64), undefined, "past the end of memory");
  assert.equal(module.call(0xffff_fff0, 32), undefined, "an address that wraps");
  assert.equal(module.call(8, 8), undefined, "the module's own memory");
  assert.equal(module.dealloc(address, 15), 0, "wrong length");
  assert.equal(module.dealloc(address + 1, 15), 0, "inside the buffer");
  assert.equal(module.dealloc(0, 16), 0, "address 0");
  assert.equal(module.dealloc(8, 8), 0, "the module's own memory");
  assert.ok(module.call(address, 16) !== undefined, "the buffer is still live and usable after the refusals");
  assert.equal(module.dealloc(address, 16), 1);
  assert.equal(module.dealloc(address, 16), 0, "a second free");
  assert.equal(module.call(address, 16), undefined, "a freed buffer");
  assert.equal(module.alloc(0xffff_ffff), 0, "4 GiB of memory");
  assert.equal(module.alloc(0xffff_fff0), 0, "memory beyond the 32-bit address space");
  assert.equal(module.memory.buffer.byteLength, size, "a refused allocation grows nothing");
  assert.equal(module.alloc(0) !== 0, true, "an empty buffer has an address");
  assert.equal(module.dealloc(module.alloc(0), 0), 1);
});

test("100 000 calls in a row leave the memory where it was", () => {
  const engine = instantiate(wasmBytes);
  const requests = [
    '{"op":"stableHash","args":["abc"]}',
    '{"op":"mean","args":[[1,2,3,4]]}',
    '{"id":7,"op":"canonicalJson","args":[{"a":[1,2,{"b":null}],"c":"d"}]}',
    '{"op":"stableHash","args":[1]}',
    "{",
    '{"op":"internal.parseFormula","args":["a*(b+c)/d",' + WIDE_LIMITS + "]}",
    '{"op":"typeAFromRepeatedObservations","args":[[1.1,1.2,1.3,1.25]]}',
  ];
  const initial = engine.memoryBytes();
  let afterWarmup = 0;
  const started = performance.now();
  for (let index = 0; index < 100_000; index += 1) {
    const response = engine.call(requests[index % requests.length] ?? "");
    if (index === 0) assert.equal(response, '{"ok":true,"value":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}');
    if (index === 999) afterWarmup = engine.memoryBytes();
  }
  const elapsed = performance.now() - started;
  const final = engine.memoryBytes();
  console.log(`100000 calls in ${elapsed.toFixed(0)} ms (${Math.round(100_000 / (elapsed / 1000))}/s); memory.buffer.byteLength ${initial} at instantiation, ${afterWarmup} after 1000 calls, ${final} after 100000`);
  assert.equal(final, afterWarmup, "the memory grew between call 1000 and call 100000");
  assert.equal(engine.alive, true);
});

test("a request with a lone surrogate never reaches the module", () => {
  const engine = instantiate(wasmBytes);
  for (const text of ["\ud800", "\udc00", 'x\ud83d"', "\ude00\ud83d", `{"op":"stableHash","args":["a\ud800b"]}`]) {
    assert.throws(() => engine.call(text), (error: unknown) => error instanceof EngineRequestError && error.reason === "lone-surrogate");
  }
  assert.equal(engine.call(`{"op":"stableHash","args":["😀"]}`), `{"ok":true,"value":"${createHash("sha256").update("😀").digest("hex")}"}`);
  assert.equal(engine.alive, true);
  assert.throws(() => engine.call(Object(1)), (error: unknown) => error instanceof EngineRequestError && error.reason === "not-a-string");
});

interface Fake {
  allocReturns?: number;
  deallocReturns?: number;
  call?: "answer" | "unreachable" | "recurse";
  protocol?: number;
}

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

function signedLeb(value: bigint): number[] {
  const out: number[] = [];
  let rest = value;
  for (;;) {
    const byte = Number(rest & 0x7fn);
    rest >>= 7n;
    const done = (rest === 0n && (byte & 0x40) === 0) || (rest === -1n && (byte & 0x40) !== 0);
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
  const bytes = [...new TextEncoder().encode(text)];
  return [...leb(bytes.length), ...bytes];
}

/** A hand-assembled module with the engine's five exports and a `call` that does what `options` says. */
function fakeModule(options: Fake): Uint8Array<ArrayBuffer> {
  const version = [...new TextEncoder().encode(`{"engine":"fake","reference":"0","protocol":${options.protocol ?? 1},"waves":[]}`)];
  const answer = [...new TextEncoder().encode('{"ok":true,"value":1}')];
  const packed = (address: number, length: number): bigint => (BigInt(address) << 32n) | BigInt(length);
  const code = (instructions: number[]): number[] => {
    const inner = [0, ...instructions, 0x0b];
    return [...leb(inner.length), ...inner];
  };
  const callBody =
    options.call === "unreachable"
      ? [0x00]
      : options.call === "recurse"
        ? [0x20, 0, 0x20, 1, 0x10, 2]
        : [0x42, ...signedLeb(packed(512, answer.length))];
  const bytes = [
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...section(1, vector([[0x60, 1, 0x7f, 1, 0x7f], [0x60, 2, 0x7f, 0x7f, 1, 0x7f], [0x60, 2, 0x7f, 0x7f, 1, 0x7e], [0x60, 0, 1, 0x7e]])),
    ...section(3, vector([[0], [1], [2], [3]])),
    ...section(5, vector([[0, 1]])),
    ...section(7, vector([[...name("memory"), 2, 0], [...name("alloc"), 0, 0], [...name("dealloc"), 0, 1], [...name("call"), 0, 2], [...name("version"), 0, 3]])),
    ...section(10, vector([code([0x41, ...signedLeb(BigInt(options.allocReturns ?? 2048))]), code([0x41, ...signedLeb(BigInt(options.deallocReturns ?? 1))]), code(callBody), code([0x42, ...signedLeb(packed(256, version.length))])])),
    ...section(11, vector([[0, 0x41, ...signedLeb(256n), 0x0b, ...leb(version.length), ...version], [0, 0x41, ...signedLeb(512n), 0x0b, ...leb(answer.length), ...answer]])),
  ];
  return new Uint8Array(bytes);
}

test("a trap kills the instance: every later call throws, a new instance works", () => {
  for (const kind of ["unreachable", "recurse"] as const) {
    const module = new WebAssembly.Module(fakeModule({ call: kind }));
    const engine = instantiate(module);
    assert.equal(engine.info().engine, "fake");
    assert.equal(engine.alive, true);
    assert.throws(() => engine.call("{}"), (error: unknown) => error instanceof EngineTrapError && error.cause instanceof Error, kind);
    assert.equal(engine.alive, false);
    assert.throws(() => engine.call("{}"), EngineTrapError, "the dead instance stays dead");
    assert.equal(instantiate(module).alive, true);
  }
  const answering = instantiate(fakeModule({ call: "answer" }));
  assert.equal(answering.call("{}"), '{"ok":true,"value":1}');
  assert.equal(answering.alive, true);
});

test("a module that refuses to free its own buffer, or cannot allocate, or speaks another protocol, is not used as if it were fine", () => {
  assert.throws(() => instantiate(fakeModule({ call: "answer", deallocReturns: 0 })), EngineTrapError, "the buffer of the version answer is refused when freed");
  const full = instantiate(fakeModule({ call: "answer", allocReturns: 0 }));
  assert.throws(() => full.call("{}"), (error: unknown) => error instanceof EngineRequestError && error.reason === "out-of-memory");
  assert.equal(full.alive, true);
  assert.throws(() => instantiate(fakeModule({ protocol: 2 })), /protocol 2/);
  assert.throws(() => instantiate(new Uint8Array([1, 2, 3])), /cannot be instantiated/);
});

test("a stack too small for the deepest request traps, and the loader says so", (t) => {
  const cargo = spawnSync("cargo", ["--version"], { stdio: "ignore", cwd: join(here, "..") });
  if (cargo.status !== 0 || !existsSync(join(here, "..", "build-wasm.mjs"))) {
    t.skip("no cargo on this machine: the small-stack module cannot be built");
    return;
  }
  const out = mkdtempSync(join(tmpdir(), "calibra-small-stack-"));
  try {
    const build = spawnSync("node", [join(here, "..", "build-wasm.mjs"), "--no-bytes", "--stack-size", "65536", "--out-dir", out, ...(process.env.CALIBRA_WASM_FEATURES?.split(" ").filter(Boolean) ?? [])], { cwd: join(here, ".."), encoding: "utf8" });
    if (build.status !== 0) {
      t.skip(`the small-stack build failed: ${build.stderr.slice(0, 400)}`);
      return;
    }
    const small = instantiate(new Uint8Array(readFileSync(join(out, "calibra_math_engine.wasm"))));
    assert.equal(field(parse(small.call('{"op":"mean","args":[[1,2]]}')), "value"), 1.5, "a shallow request is fine on a 64 KiB stack");
    const deepest = canonicalJsonNesting("alternating", MAX_JSON_DEPTH);
    assert.throws(() => small.call(deepest), (error: unknown) => error instanceof EngineTrapError && /memory access out of bounds|unreachable|RuntimeError/i.test(String(error.cause)), "64 KiB of stack cannot hold the deepest request");
    assert.equal(small.alive, false);
    assert.throws(() => small.call('{"op":"mean","args":[[1,2]]}'), EngineTrapError);
    console.log(`64 KiB stack, deepest request: trapped as expected, the instance is dead`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("a request that exhausts the 32-bit address space traps the module (opt in: CALIBRA_HOSTILE_OOM=1, takes about 2 GiB and five seconds)", (t) => {
  if (process.env.CALIBRA_HOSTILE_OOM !== "1") {
    t.skip("set CALIBRA_HOSTILE_OOM=1");
    return;
  }
  const engine = instantiate(wasmBytes);
  const text = `{"op":"mean","args":[[${"1,".repeat(70_000_000 - 1)}1]]}`;
  assert.throws(() => engine.call(text), (error: unknown) => error instanceof EngineTrapError && /unreachable/.test(String(error.cause)));
  assert.equal(engine.alive, false);
  console.log(`a ${(text.length / MiB).toFixed(0)} MiB array of numbers: the module aborted on a failed allocation (memory ${(engine.memoryBytes() / MiB).toFixed(0)} MiB), the loader threw EngineTrapError`);
});

test("maxRequestBytes keeps a large request from the module", () => {
  const engine = instantiate(wasmBytes, { maxRequestBytes: 1000 });
  assert.equal(field(parse(engine.call('{"op":"mean","args":[[1,2]]}')), "value"), 1.5);
  assert.throws(() => engine.call(`{"op":"stableHash","args":["${"€".repeat(400)}"]}`), (error: unknown) => error instanceof EngineRequestError && error.reason === "too-large");
  assert.equal(engine.alive, true);
});

test("running out of the host's own stack inside the module is a trap too", () => {
  const script = `
    import { readFileSync } from "node:fs";
    import { instantiate, EngineTrapError } from ${JSON.stringify(join(here, "engine.ts"))};
    import { canonicalJsonNesting } from ${JSON.stringify(join(here, "deep-requests.ts"))};
    const engine = instantiate(new Uint8Array(readFileSync(${JSON.stringify(wasmPath)})));
    let outcome = "no error";
    try { engine.call(canonicalJsonNesting("arrays", 1200)); } catch (error) { outcome = (error instanceof EngineTrapError ? "EngineTrapError: " : "other: ") + String(error.cause ?? error); }
    console.log(JSON.stringify({ outcome, alive: engine.alive }));
  `;
  let seen: { outcome: string; alive: boolean } | undefined;
  for (const kib of [120, 150, 180, 220]) {
    const child = spawnSync(process.execPath, [`--stack-size=${kib}`, "--input-type=module", "-e", script], { encoding: "utf8" });
    const line = child.stdout.trim().split("\n").at(-1);
    if (child.status !== 0 || line === undefined) continue;
    const parsed: unknown = JSON.parse(line);
    if (String(field(parsed, "outcome")).startsWith("EngineTrapError")) {
      seen = { outcome: String(field(parsed, "outcome")), alive: field(parsed, "alive") === true };
      console.log(`node --stack-size=${kib}: ${seen.outcome}; alive ${String(seen.alive)}`);
      break;
    }
  }
  assert.ok(seen !== undefined, "no host stack size in 120-220 KiB made the deepest request overflow it");
  assert.equal(seen.alive, false);
});
