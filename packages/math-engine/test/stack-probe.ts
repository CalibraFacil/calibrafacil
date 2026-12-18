// How much of the module's shadow stack the deepest requests use, and the
// check that the margin stays at least two: the stack size linked into the
// module (`-zstack-size` in rust/.cargo/config.toml) is chosen from this.
//
//   node test/stack-probe.ts [--wasm file] [--stack bytes] [--check]
//
// The module is linked with the stack first (rustc's default for the wasm
// targets), so the stack is the memory below its size: the probe paints it
// before `_start` runs and reads how far down the program wrote, a high-water
// mark in bytes. Each request runs in a fresh instance through the client's
// WASI shim, exactly as a caller's would, so the stack it sees includes the
// standard library's reading, the engine and the writing of the response.
// --stack defaults to the size the build recorded next to the module
// (calibra_math_engine.build.json, which build-wasm.mjs checked against the
// module's own stack pointer). --check fails when a request traps, is not
// answered, or uses more than half of the stack.

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { MathEngineTrapError } from "../src/errors.ts";
import { runProgram, splitResponses } from "../src/wasi.ts";
import { deepRequests } from "./deep-requests.ts";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
let wasmPath = join(here, "..", "wasm", "calibra_math_engine.wasm");
let stackArgument: number | undefined;
let check = false;
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index];
  if (argument === "--wasm") {
    index += 1;
    wasmPath = resolve(args[index] ?? "");
  } else if (argument === "--stack") {
    index += 1;
    stackArgument = Number(args[index]);
  } else if (argument === "--check") check = true;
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
const encoder = new TextEncoder();

let lowest = 0;
const observe = (memory: WebAssembly.Memory, phase: "before-start" | "after-run"): void => {
  const words = new Uint32Array(memory.buffer, 0, stack / 4);
  if (phase === "before-start") {
    words.fill(PAINT);
    return;
  }
  let first = 0;
  while (first < words.length && words[first] === PAINT) first += 1;
  lowest = first * 4;
};

let worst = 0;
let failed = false;
for (const request of deepRequests()) {
  let shown: string;
  try {
    const output = runProgram(module, encoder.encode(`${request.text}\n`), { observe });
    const [response = ""] = splitResponses(output, 1);
    const used = stack - lowest;
    worst = Math.max(worst, used);
    const outcome = response.startsWith('{"ok":true') ? "ok" : (/"code":"([A-Z_0-9]+)"/.exec(response)?.[1] ?? "?");
    if (outcome === "?") failed = true;
    shown = `${(used / 1024).toFixed(1).padStart(8)} KiB  ${outcome.padEnd(24)}`;
  } catch (error) {
    if (!(error instanceof MathEngineTrapError)) throw error;
    failed = true;
    shown = `    TRAP  ${String(error.cause ?? error.message).slice(0, 60)}`;
  }
  console.log(`${shown}  ${request.name}`);
}
console.log(`stack ${stack / 1024} KiB, worst ${(worst / 1024).toFixed(1)} KiB (${((100 * worst) / stack).toFixed(1)}% of it)${failed ? ", a request TRAPPED or was not answered" : ""}`);
if (failed || (check && worst > stack / 2)) process.exitCode = 1;
