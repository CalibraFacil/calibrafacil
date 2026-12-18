// How much linear memory each request of a corpus needs, one fresh instance
// per request: the measurement the module's memory ceiling (--max-memory in
// rust/.cargo/config.toml) is chosen from, and the check that the ceiling is
// still far enough above what real requests use.
//
//   node rust/js/memory-probe.ts [--wasm file] [--check] [--top n] [dir...]
//
// The committed corpus is always read; `dir...` are soak corpora. The module
// should be built with a ceiling above the largest request (build-wasm.mjs
// --max-memory 4294967296 --out-dir somewhere) so that the measurement is not
// the ceiling itself; a request that traps is reported with the memory it had
// when it did. --check fails when the largest request needs more than a quarter
// of the ceiling of the module given.
//
// Memory only grows inside an instance, so the size at the end of a run is its
// high-water mark. It includes the 1 MiB stack and the module's static data.

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { corpusFiles, requestTexts } from "./corpus.ts";
import { EngineTrapError, instantiate } from "./engine.ts";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
let wasmPath = join(here, "calibra_math_engine.wasm");
let check = false;
let top = 10;
const roots = [join(here, "..", "conformance", "vectors")];
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index] ?? "";
  if (argument === "--wasm") wasmPath = resolve(args[++index] ?? "");
  else if (argument === "--check") check = true;
  else if (argument === "--top") top = Number(args[++index]);
  else if (argument.startsWith("--")) throw new Error(`unknown option ${argument}`);
  else roots.push(resolve(argument));
}

const MiB = 1024 * 1024;
const bytes = new Uint8Array(readFileSync(wasmPath));
const module = new WebAssembly.Module(bytes);
const memorySection = WebAssembly.Module.exports(module).some((entry) => entry.name === "memory");
if (!memorySection) throw new Error("no memory export");

let observed = 0;
const engine = instantiate(module, {
  maxRequestBytes: 1 << 30,
  observe: (memory, phase) => {
    if (phase === "after-run") observed = memory.buffer.byteLength;
  },
});

interface Sample {
  readonly id: string;
  readonly requestBytes: number;
  readonly memory: number;
  readonly trapped: boolean;
}

const samples: Sample[] = [];
const idOf = (request: string): string => /^\{"id":"((?:[^"\\]|\\.)*)"/.exec(request)?.[1] ?? request.slice(0, 60);
for (const root of roots) {
  for (const file of corpusFiles(root)) {
    for (const request of requestTexts(readFileSync(file, "utf8"))) {
      let trapped = false;
      try {
        engine.call(request);
      } catch (error) {
        if (!(error instanceof EngineTrapError)) throw error;
        trapped = true;
      }
      samples.push({ id: idOf(request), requestBytes: Buffer.byteLength(request), memory: observed, trapped });
    }
  }
}

samples.sort((a, b) => b.memory - a.memory);
const sorted = [...samples].sort((a, b) => a.memory - b.memory);
const at = (fraction: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))]?.memory ?? 0;
const baseline = sorted[0]?.memory ?? 0;
console.log(`${samples.length} requests, one fresh instance each (${roots.length} corpus roots)`);
console.log(`memory: smallest ${(baseline / MiB).toFixed(2)} MiB, median ${(at(0.5) / MiB).toFixed(2)}, p99 ${(at(0.99) / MiB).toFixed(2)}, p99.99 ${(at(0.9999) / MiB).toFixed(2)}, largest ${((samples[0]?.memory ?? 0) / MiB).toFixed(2)} MiB`);
console.log(`traps: ${samples.filter((sample) => sample.trapped).length}`);
console.log(`the ${top} largest:`);
for (const sample of samples.slice(0, top)) {
  console.log(`  ${(sample.memory / MiB).toFixed(2).padStart(9)} MiB  ${String(sample.requestBytes).padStart(9)} request bytes  ${sample.trapped ? "TRAP " : ""}${sample.id}`);
}

const largest = samples[0]?.memory ?? 0;
if (check) {
  const record: unknown = JSON.parse(readFileSync(join(dirname(wasmPath), "calibra_math_engine.build.json"), "utf8"));
  const memory: unknown = typeof record === "object" && record !== null ? Reflect.get(record, "memory") : undefined;
  const pages: unknown = typeof memory === "object" && memory !== null ? Reflect.get(memory, "maximumPages") : undefined;
  const ceiling = Number(pages) * 65536;
  console.log(`ceiling ${(ceiling / MiB).toFixed(0)} MiB, largest request ${(largest / MiB).toFixed(2)} MiB (${((100 * largest) / ceiling).toFixed(1)}% of it)`);
  if (largest > ceiling / 4 || samples.some((sample) => sample.trapped)) process.exit(1);
}
