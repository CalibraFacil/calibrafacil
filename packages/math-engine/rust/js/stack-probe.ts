// Measures how much of the module's shadow stack the deepest requests use, in a
// build whose stack size is known, and fails when the margin is thinner than
// half. The module is linked with the stack first (rustc's default for the
// wasm targets), so the stack is the memory below its size and the host can
// paint it before `_start` runs and see how far down the program wrote: a
// high-water mark in bytes. When the stack is too small the engine's own writes
// run off the bottom of memory and the module traps, which is also reported.
//
//   node rust/js/stack-probe.ts [--wasm file] [--stack bytes] [--check]
//
// --stack defaults to the size the build recorded next to the module
// (calibra_math_engine.build.json, which build-wasm.mjs checked against the
// module's own stack pointer).
//
// Each request runs through the loader, in a fresh instance, exactly as a
// caller's would: the program reads it from standard input, so the stack the
// probe sees includes the standard library's reading, the engine's recursion
// and the writing of the response. Re-run it whenever a layer that recurses
// (evaluator, derivatives) lands.

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { deepRequests } from "./deep-requests.ts";
import { EngineTrapError, instantiate } from "./engine.ts";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
let wasmPath = join(here, "calibra_math_engine.wasm");
let stackArgument: number | undefined;
let check = false;
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index];
  if (argument === "--wasm") wasmPath = resolve(args[++index] ?? "");
  else if (argument === "--stack") stackArgument = Number(args[++index]);
  else if (argument === "--check") check = true;
  else throw new Error(`unknown argument ${argument}`);
}

function recordedStack(): number {
  const record: unknown = JSON.parse(readFileSync(join(dirname(wasmPath), "calibra_math_engine.build.json"), "utf8"));
  const stack: unknown = typeof record === "object" && record !== null ? Reflect.get(record, "stackBytes") : undefined;
  if (typeof stack !== "number") throw new Error("the build record has no stackBytes");
  return stack;
}

const stack = stackArgument ?? recordedStack();
const PAINT = 0xa5a5a5a5;
const module = new WebAssembly.Module(readFileSync(wasmPath));

interface Measurement {
  readonly name: string;
  readonly used: number | "trap";
  readonly response: string;
}

let lowest = 0;
const engine = instantiate(module, {
  maxRequestBytes: 1 << 30,
  observe: (memory, phase) => {
    const words = new Uint32Array(memory.buffer, 0, stack / 4);
    if (phase === "before-start") {
      words.fill(PAINT);
      return;
    }
    let first = 0;
    while (first < words.length && words[first] === PAINT) first += 1;
    lowest = first * 4;
  },
});

function measure(name: string, text: string): Measurement {
  try {
    const response = engine.call(text);
    return { name, used: stack - lowest, response: response.slice(0, 60) };
  } catch (error) {
    if (error instanceof EngineTrapError) return { name, used: "trap", response: String(error.cause ?? error) };
    throw error;
  }
}

let worst = 0;
let trapped = false;
for (const request of deepRequests()) {
  const result = measure(request.name, request.text);
  if (result.used === "trap") trapped = true;
  else worst = Math.max(worst, result.used);
  const shown = result.used === "trap" ? "TRAP" : `${(result.used / 1024).toFixed(1).padStart(8)} KiB`;
  console.log(`${shown}  ${request.name}`);
}
console.log(`stack ${stack / 1024} KiB, worst ${(worst / 1024).toFixed(1)} KiB (${((100 * worst) / stack).toFixed(1)}% of it)${trapped ? ", TRAPPED" : ""}`);
if (trapped || (check && worst > stack / 2)) process.exit(1);
