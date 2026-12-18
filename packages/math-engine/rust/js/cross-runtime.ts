// Sends every request of the conformance corpus through the WebAssembly module
// and prints, as one line of JSON, what the runtime made of them: the SHA-256 of
// the concatenated responses (each followed by a newline, which is exactly what
// the native CLI writes), one digest per corpus file, the speed and the memory.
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
let responsesOut: string | undefined;
const extraDirectories: string[] = [];
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index] ?? "";
  if (argument === "--wasm") wasmPath = resolve(args[++index] ?? "");
  else if (argument === "--responses-out") responsesOut = resolve(args[++index] ?? "");
  else if (argument.startsWith("--")) throw new Error(`unknown option ${argument}`);
  else extraDirectories.push(resolve(argument));
}

const wasmBytes = readFileSync(wasmPath);
const engine = instantiate(new Uint8Array(wasmBytes.buffer, wasmBytes.byteOffset, wasmBytes.byteLength));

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
let elapsed = 0;
for (const input of inputs) {
  const digest = createHash("sha256");
  const started = performance.now();
  const responses: string[] = [];
  for (const request of input.requests) {
    try {
      responses.push(engine.call(request));
    } catch (error) {
      console.error(`${input.label}: request ${responses.length + 1} failed: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
      process.exit(1);
    }
  }
  elapsed += performance.now() - started;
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

const runtime = runtimeName();
console.log(
  JSON.stringify({
    runtime: runtime.name,
    version: runtime.version,
    engine: engine.info(),
    wasmSha256: createHash("sha256").update(wasmBytes).digest("hex"),
    cases,
    seconds: elapsed / 1000,
    casesPerSecond: Math.round(cases / (elapsed / 1000)),
    memoryBytes: engine.memoryBytes(),
    total: total.digest("hex"),
    files,
  }),
);
