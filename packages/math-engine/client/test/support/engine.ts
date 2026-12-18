// The engine the tests run: the module committed with the client
// (client/wasm), or another build named by MATH_ENGINE_WASM (with its digest in
// MATH_ENGINE_SHA256), for trying a module before it is pinned.

import process from "node:process";

import { loadMathEngine } from "../../src/index.ts";
import type { MathEngine } from "../../src/index.ts";

let loaded: Promise<MathEngine> | undefined;

export function testModule(): { path?: string; sha256?: string } {
  const path = process.env.MATH_ENGINE_WASM;
  const sha256 = process.env.MATH_ENGINE_SHA256;
  return { ...(path === undefined || path === "" ? {} : { path }), ...(sha256 === undefined || sha256 === "" ? {} : { sha256 }) };
}

export function testEngine(): Promise<MathEngine> {
  const module = testModule();
  loaded ??= loadMathEngine(module.path === undefined ? undefined : { path: module.path }, module.sha256 === undefined ? {} : { expectedSha256: module.sha256 });
  return loaded;
}

export function runtimeName(): "node" | "bun" | "deno" {
  if (typeof Reflect.get(globalThis, "Deno") === "object") return "deno";
  if (typeof Reflect.get(globalThis, "Bun") === "object") return "bun";
  return "node";
}
