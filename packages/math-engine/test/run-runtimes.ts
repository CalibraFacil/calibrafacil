// The client's proof on every runtime: its tests and the whole oracle corpus
// under Node, Bun and Deno, and the answers digest of the corpus compared
// across them (the same bytes everywhere, SPEC 1.1).
//
//   node test/run-runtimes.ts [--skip bun] [--skip deno] [--no-oracle]
//
// Deno is $DENO, `deno` on the PATH, or ~/.cache/calibra-rust/deno/deno.
// MATH_ENGINE_WASM / MATH_ENGINE_SHA256 (another build) and
// MATH_ENGINE_SMALL_WASM (the trap test) are passed on.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const tests = ["decimal", "engine", "hostile", "load", "module", "protocol-doc", "security", "sha256", "worker"].map((name) => `${name}.test.ts`);
const skip = new Set(process.argv.flatMap((argument, index) => (argument === "--skip" ? [process.argv[index + 1] ?? ""] : [])));
const oracle = !process.argv.includes("--no-oracle");

function deno(): string | undefined {
  const candidates = [process.env.DENO, "deno", join(homedir(), ".cache", "calibra-rust", "deno", "deno")];
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== "" && spawnSync(candidate, ["--version"], { stdio: "ignore" }).status === 0) return candidate;
  }
  return undefined;
}

const denoBinary = deno();
const runtimes: { name: string; test: string[]; script: string[] }[] = [
  { name: "node", test: ["node", "--expose-gc", "--test", ...tests.map((file) => join(here, file))], script: ["node", "--no-warnings"] },
  { name: "bun", test: ["bun", "test", "--timeout", "180000", ...tests.map((file) => `./${file}`)], script: ["bun"] },
  ...(denoBinary === undefined ? [] : [{ name: "deno", test: [denoBinary, "test", "--no-check", "-A", here], script: [denoBinary, "run", "--no-check", "-A"] }]),
];

const scratch = join(homedir(), ".cache", "calibra-rust", "scratch", "client");
mkdirSync(scratch, { recursive: true });
const rows: string[] = [];
const digests = new Map<string, string>();
let failed = false;
for (const runtime of runtimes) {
  if (skip.has(runtime.name)) continue;
  const [command = "", ...args] = runtime.test;
  const started = performance.now();
  const result = spawnSync(command, args, { cwd: here, encoding: "utf8", env: process.env, maxBuffer: 1 << 26 });
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const output = `${result.stdout}${result.stderr}`;
  const passed = result.status === 0;
  failed ||= !passed;
  rows.push(`${runtime.name.padEnd(5)} tests  ${passed ? "pass" : "FAIL"} in ${seconds} s`);
  if (!passed) console.log(output.split("\n").slice(-60).join("\n"));
  if (!oracle) continue;
  const json = join(scratch, `oracle-${runtime.name}.json`);
  const [scriptCommand = "", ...scriptArgs] = runtime.script;
  const run = spawnSync(scriptCommand, [...scriptArgs, join(here, "oracle.ts"), "--json", json, "--show", "0", ...(process.env.MATH_ENGINE_WASM ? ["--wasm", process.env.MATH_ENGINE_WASM] : []), ...(process.env.MATH_ENGINE_SHA256 ? ["--sha256", process.env.MATH_ENGINE_SHA256] : [])], {
    cwd: here,
    encoding: "utf8",
    maxBuffer: 1 << 26,
  });
  if (run.status !== 0 || !existsSync(json)) {
    failed = true;
    rows.push(`${runtime.name.padEnd(5)} oracle FAILED TO RUN\n${run.stderr.slice(-2000)}`);
    continue;
  }
  const report: unknown = JSON.parse(readFileSync(json, "utf8"));
  if (typeof report !== "object" || report === null) continue;
  const field = (name: string): string => String(Reflect.get(report, name));
  const differing: unknown = Reflect.get(report, "differing");
  digests.set(runtime.name, field("answersDigest"));
  rows.push(`${runtime.name.padEnd(5)} oracle ${field("cases")} cases, ${Array.isArray(differing) ? differing.length : "?"} differ, ${field("seconds")} s (${field("casesPerSecond")}/s), answers ${field("answersDigest").slice(0, 16)}`);
}
const distinct = new Set(digests.values());
if (distinct.size > 1) failed = true;
console.log(rows.join("\n"));
if (oracle) console.log(distinct.size <= 1 ? "the answers are the same bytes on every runtime" : "the answers DIFFER between runtimes");
process.exitCode = failed ? 1 : 0;
