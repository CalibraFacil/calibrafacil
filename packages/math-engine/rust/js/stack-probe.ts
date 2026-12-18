// Measures how much of the module's shadow stack the deepest requests use, in a
// build whose stack size is known, and fails when the margin is thinner than
// half. The module is linked with the stack first (the Rust target's default),
// so the stack is the memory below its size and the host can paint it before a
// call and see how far down the call wrote: a high-water mark in bytes. When
// the stack is too small the engine's own writes run off the bottom of memory
// and the module traps, which is also reported.
//
//   node rust/js/stack-probe.ts [--wasm file] [--stack bytes] [--check]
//
// --stack defaults to the size .cargo/config.toml links the module with.
//
// Re-run it whenever a layer that recurses (evaluator, derivatives) lands.

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { deepRequests } from "./deep-requests.ts";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
let wasmPath = join(here, "calibra_math_engine.wasm");
const configured = /zstack-size=(\d+)/.exec(readFileSync(join(here, "..", ".cargo", "config.toml"), "utf8"));
let stack = Number(configured?.[1] ?? 1024 * 1024);
let check = false;
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index];
  if (argument === "--wasm") wasmPath = resolve(args[++index] ?? "");
  else if (argument === "--stack") stack = Number(args[++index]);
  else if (argument === "--check") check = true;
  else throw new Error(`unknown argument ${argument}`);
}

const PAINT = 0xa5a5a5a5;
const module = new WebAssembly.Module(readFileSync(wasmPath));
const encoder = new TextEncoder();

function exportedFunction(instance: WebAssembly.Instance, name: string): (...args: number[]) => unknown {
  const value = instance.exports[name];
  if (typeof value !== "function") throw new Error(`no export ${name}`);
  return (...callArguments) => value(...callArguments);
}

interface Measurement {
  readonly name: string;
  readonly used: number | "trap";
  readonly response: string;
}

function measure(name: string, text: string): Measurement {
  const instance = new WebAssembly.Instance(module, {});
  const memory = instance.exports.memory;
  if (!(memory instanceof WebAssembly.Memory)) throw new Error("no memory");
  const alloc = exportedFunction(instance, "alloc");
  const call = exportedFunction(instance, "call");
  const bytes = encoder.encode(text);
  const address = Number(alloc(bytes.length)) >>> 0;
  new Uint8Array(memory.buffer, address, bytes.length).set(bytes);
  new Uint32Array(memory.buffer, 0, stack / 4).fill(PAINT);
  let packed: unknown;
  try {
    packed = call(address, bytes.length);
  } catch (error) {
    if (error instanceof WebAssembly.RuntimeError || error instanceof RangeError) return { name, used: "trap", response: String(error) };
    throw error;
  }
  const words = new Uint32Array(memory.buffer, 0, stack / 4);
  let first = 0;
  while (first < words.length && words[first] === PAINT) first += 1;
  const response = (() => {
    if (typeof packed !== "bigint") return "";
    const value = BigInt.asUintN(64, packed);
    return new TextDecoder().decode(new Uint8Array(memory.buffer, Number(value >> 32n), Number(value & 0xffff_ffffn))).slice(0, 60);
  })();
  return { name, used: stack - first * 4, response };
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
