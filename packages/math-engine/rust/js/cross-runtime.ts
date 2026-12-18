// Sends every request of the conformance corpus through the WebAssembly module
// and prints, as one line of JSON, what the runtime made of them: the SHA-256 of
// the concatenated responses (each followed by a newline, which is exactly what
// the native module program writes), one digest per corpus file, and the speed
// two ways: one request per `call` (a fresh instance each) and each corpus file
// as one `callMany` (one instance for the file). Both ways must give the same
// responses, byte for byte, or the run fails. It also measures what one
// instantiation costs.
//
// The same file runs under Node (`node cross-runtime.ts`), Bun and Deno:
//
//   node rust/js/cross-runtime.ts [--wasm file] [--responses-out file] [dir...]
//   bun  rust/js/cross-runtime.ts ...
//   deno run --allow-read --allow-write --allow-env rust/js/cross-runtime.ts ...
//
// `dir...` are extra corpus directories (soak corpora); the committed vectors
// are always read first. run-cross-runtime.ts runs it under every runtime and
// compares the answers.

import { createHash } from "node:crypto";
import { closeSync, openSync, readFileSync, writeSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { instantiate } from "./engine.ts";
import { corpusFiles, corpusLabel, requestTexts } from "./corpus.ts";

const here = dirname(fileURLToPath(import.meta.url));
const conformanceRoot = resolve(here, "../conformance");
const vectorsRoot = join(conformanceRoot, "vectors");

function versionOf(holder: unknown, key: string): string {
  const value: unknown = typeof holder === "object" && holder !== null ? Reflect.get(holder, key) : undefined;
  return typeof value === "string" ? value : "?";
}

function runtimeName(): { name: string; version: string } {
  const deno: unknown = Reflect.get(globalThis, "Deno");
  const bun: unknown = Reflect.get(globalThis, "Bun");
  if (typeof deno === "object" && deno !== null) return { name: "deno", version: versionOf(Reflect.get(deno, "version"), "deno") };
  if (typeof bun === "object" && bun !== null) return { name: "bun", version: versionOf(bun, "version") };
  return { name: "node", version: process.versions.node };
}

const args = process.argv.slice(2);
let wasmPath = join(here, "calibra_math_engine.wasm");
let explicitWasm = false;
let responsesOut: string | undefined;
const extraDirectories: string[] = [];
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index] ?? "";
  if (argument === "--wasm") {
    wasmPath = resolve(args[++index] ?? "");
    explicitWasm = true;
  }
  else if (argument === "--responses-out") responsesOut = resolve(args[++index] ?? "");
  else if (argument.startsWith("--")) throw new Error(`unknown option ${argument}`);
  else extraDirectories.push(resolve(argument));
}

const wasmBytes = readFileSync(wasmPath);
const bytesOfModule = new Uint8Array(wasmBytes.buffer, wasmBytes.byteOffset, wasmBytes.byteLength);
const engine = instantiate(bytesOfModule, { verify: !explicitWasm });
const compiled = new WebAssembly.Module(bytesOfModule);

const roots = [vectorsRoot, ...extraDirectories];
const inputs: Array<{ label: string; requests: string[] }> = [];
for (const [index, root] of roots.entries()) {
  for (const file of corpusFiles(root)) {
    inputs.push({ label: corpusLabel(root, file, index), requests: requestTexts(readFileSync(file, "utf8")) });
  }
}

const out = responsesOut === undefined ? undefined : openSync(responsesOut, "w");
let pending = "";
const emit = (text: string): void => {
  if (out === undefined) return;
  pending += text;
  if (pending.length > 1 << 20) {
    writeSync(out, pending);
    pending = "";
  }
};

const total = createHash("sha256");
const files: Record<string, string> = {};
let cases = 0;
let callElapsed = 0;
let manyElapsed = 0;
for (const input of inputs) {
  const digest = createHash("sha256");
  let started = performance.now();
  const responses: string[] = [];
  for (const request of input.requests) {
    try {
      responses.push(engine.call(request));
    } catch (error) {
      console.error(`${input.label}: request ${responses.length + 1} failed: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
      process.exit(1);
    }
  }
  callElapsed += performance.now() - started;

  started = performance.now();
  let batched: string[];
  try {
    batched = engine.callMany(input.requests);
  } catch (error) {
    console.error(`${input.label}: callMany failed: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    process.exit(1);
  }
  manyElapsed += performance.now() - started;
  if (batched.length !== responses.length || batched.some((response, index) => response !== responses[index])) {
    console.error(`${input.label}: callMany and call answered differently`);
    process.exit(1);
  }

  for (const response of responses) {
    const line = `${response}\n`;
    digest.update(line);
    total.update(line);
    emit(line);
  }
  files[input.label] = digest.digest("hex");
  cases += input.requests.length;
}
if (out !== undefined) {
  writeSync(out, pending);
  closeSync(out);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

const stubImports = { wasi_snapshot_preview1: { environ_get: () => 0, environ_sizes_get: () => 0, fd_read: () => 0, fd_write: () => 0, proc_exit: () => 0 } };
const smallest = '{"op":"mean","args":[[1,2]]}';
for (let warm = 0; warm < 300; warm += 1) {
  engine.call(smallest);
  void new WebAssembly.Instance(compiled, stubImports);
}
const instantiateMicros: number[] = [];
const smallestMicros: number[] = [];
for (let round = 0; round < 40; round += 1) {
  let started = performance.now();
  for (let index = 0; index < 100; index += 1) void new WebAssembly.Instance(compiled, stubImports);
  instantiateMicros.push(((performance.now() - started) / 100) * 1000);
  started = performance.now();
  for (let index = 0; index < 100; index += 1) engine.call(smallest);
  smallestMicros.push(((performance.now() - started) / 100) * 1000);
}

const runtime = runtimeName();
console.log(
  JSON.stringify({
    runtime: runtime.name,
    version: runtime.version,
    engine: engine.info(),
    wasmSha256: createHash("sha256").update(wasmBytes).digest("hex"),
    cases,
    seconds: callElapsed / 1000,
    casesPerSecond: Math.round(cases / (callElapsed / 1000)),
    manyCasesPerSecond: Math.round(cases / (manyElapsed / 1000)),
    instantiateMicros: Math.round(median(instantiateMicros) * 10) / 10,
    smallestCallMicros: Math.round(median(smallestMicros) * 10) / 10,
    total: total.digest("hex"),
    files,
  }),
);
