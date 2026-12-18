// The cross-runtime proof: the same corpus through the engine under Node, Bun,
// Deno (the WebAssembly module, through the loader) and the native module
// program, and the four response streams must be byte-identical.
//
//   node rust/js/run-cross-runtime.ts [--build] [--no-default-features] [--features a,b]
//                                     [--native file] [--cli file] [--skip bun,deno,node,native] [dir...]
//
// - `--build` builds the module (build-wasm.mjs), the native module program and the
//   conformance CLI first, passing the feature options to all three; without it the
//   existing artifacts are used.
// - the native program is the one `--build` made, `--native file`, or $CALIBRA_MATH_ENGINE_MODULE;
//   it is the same crate as the WebAssembly module, built for this machine, and reads
//   the requests on standard input like the module does.
// - the CLI, which judges, is the one `--build` made, `--cli file`, or $CALIBRA_MATH_ENGINE_CLI.
// - Deno is $DENO, `deno` on the PATH, or ~/.cache/calibra-rust/deno/deno.
// - `dir...` are extra corpus directories (soak corpora) read after the committed one.
//
// Then the responses of the WebAssembly path are judged by the corpus rules
// (the CLI's `check-responses`), so that "the same bytes as native" and "the
// verdicts of the corpus" are both shown for the module itself.
// Exit code 0 only when every stream is identical and no case fails.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { corpusFiles, corpusLabel, requestTexts } from "./corpus.ts";

const here = dirname(fileURLToPath(import.meta.url));
const rustDir = resolve(here, "..");
const vectorsRoot = join(rustDir, "conformance", "vectors");
const wasmPath = join(here, "calibra_math_engine.wasm");
const crossRuntimeScript = join(here, "cross-runtime.ts");

const args = process.argv.slice(2);
let build = false;
let cliPath = process.env.CALIBRA_MATH_ENGINE_CLI;
let nativePath = process.env.CALIBRA_MATH_ENGINE_MODULE;
const skip = new Set<string>();
const cargoFeatureArguments: string[] = [];
const buildScriptArguments: string[] = [];
const extraDirectories: string[] = [];
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index] ?? "";
  if (argument === "--build") build = true;
  else if (argument === "--no-default-features") {
    cargoFeatureArguments.push(argument);
    buildScriptArguments.push(argument);
  } else if (argument === "--features") {
    const value = args[++index] ?? "";
    cargoFeatureArguments.push(argument, value);
    buildScriptArguments.push(argument, value);
  } else if (argument === "--cli") cliPath = resolve(args[++index] ?? "");
  else if (argument === "--native") nativePath = resolve(args[++index] ?? "");
  else if (argument === "--skip") for (const name of (args[++index] ?? "").split(",")) skip.add(name);
  else if (argument.startsWith("--")) throw new Error(`unknown option ${argument}`);
  else extraDirectories.push(resolve(argument));
}

function run(command: string, commandArguments: string[], options: { input?: string; cwd?: string } = {}) {
  const started = performance.now();
  const result = spawnSync(command, commandArguments, {
    cwd: options.cwd ?? rustDir,
    input: options.input,
    encoding: "utf8",
    maxBuffer: 1 << 30,
    stdio: ["pipe", "pipe", "inherit"],
  });
  return { ...result, seconds: (performance.now() - started) / 1000 };
}

if (build) {
  const built = spawnSync("node", [join(rustDir, "build-wasm.mjs"), ...buildScriptArguments], { cwd: rustDir, stdio: ["ignore", "inherit", "inherit"] });
  if (built.status !== 0) throw new Error("building the module failed");
  const cargo = run("cargo", ["build", "--locked", "--release", "--package", "calibra-math-engine-cli", "--package", "calibra-math-engine-module", "--message-format=json-render-diagnostics", ...cargoFeatureArguments]);
  if (cargo.status !== 0) throw new Error("building the native programs failed");
  for (const line of cargo.stdout.split("\n")) {
    if (!line.startsWith("{")) continue;
    const message: unknown = JSON.parse(line);
    const executable = typeof message === "object" && message !== null ? Reflect.get(message, "executable") : undefined;
    if (typeof executable !== "string") continue;
    if (executable.endsWith("calibra-math-engine-cli")) cliPath = executable;
    if (executable.endsWith("calibra-math-engine-module")) nativePath = executable;
  }
}
if (!existsSync(wasmPath)) throw new Error(`${wasmPath} does not exist: run the build first (pnpm wasm:build, or pass --build)`);
if (cliPath === undefined || !existsSync(cliPath)) throw new Error("no conformance CLI: pass --build, --cli <file> or set CALIBRA_MATH_ENGINE_CLI");
if (nativePath === undefined || !existsSync(nativePath)) throw new Error("no native module program: pass --build, --native <file> or set CALIBRA_MATH_ENGINE_MODULE");

interface Result {
  readonly name: string;
  readonly version: string;
  readonly cases: number;
  readonly casesPerSecond: number;
  readonly manyCasesPerSecond: number | undefined;
  readonly instantiateMicros: number | undefined;
  readonly smallestCallMicros: number | undefined;
  readonly total: string;
  readonly files: ReadonlyMap<string, string>;
}

function parseChild(name: string, text: string): Result {
  const line = text.trim().split("\n").at(-1) ?? "";
  const parsed: unknown = JSON.parse(line);
  const get = (key: string): unknown => (typeof parsed === "object" && parsed !== null ? Reflect.get(parsed, key) : undefined);
  const files = get("files");
  if (typeof get("version") !== "string" || typeof get("cases") !== "number" || typeof get("casesPerSecond") !== "number" || typeof get("total") !== "string" || typeof files !== "object" || files === null) {
    throw new Error(`${name}: unreadable answer: ${line.slice(0, 200)}`);
  }
  const optional = (key: string): number | undefined => {
    const value = get(key);
    return typeof value === "number" ? value : undefined;
  };
  return {
    name,
    version: String(get("version")),
    cases: Number(get("cases")),
    casesPerSecond: Number(get("casesPerSecond")),
    manyCasesPerSecond: optional("manyCasesPerSecond"),
    instantiateMicros: optional("instantiateMicros"),
    smallestCallMicros: optional("smallestCallMicros"),
    total: String(get("total")),
    files: new Map(Object.entries(files).map(([key, value]) => [key, String(value)])),
  };
}

const roots = [vectorsRoot, ...extraDirectories];
const labelled: Array<{ label: string; requests: string[] }> = [];
for (const [index, root] of roots.entries()) {
  for (const file of corpusFiles(root)) labelled.push({ label: corpusLabel(root, file, index), requests: requestTexts(readFileSync(file, "utf8")) });
}

function denoCommand(): string | undefined {
  const candidates = [process.env.DENO, join(homedir(), ".cache", "calibra-rust", "deno", "deno")];
  for (const candidate of candidates) if (candidate !== undefined && existsSync(candidate)) return candidate;
  return spawnSync("deno", ["--version"], { stdio: "ignore" }).status === 0 ? "deno" : undefined;
}

const scratch = mkdtempSync(join(tmpdir(), "calibra-cross-runtime-"));
const responsesPath = join(scratch, "responses.jsonl");
const results: Result[] = [];
const problems: string[] = [];
try {
  const extra = extraDirectories;
  const runtimes: Array<{ name: string; command: string | undefined; arguments: string[] }> = [
    { name: "node", command: process.execPath, arguments: [crossRuntimeScript, "--responses-out", responsesPath, ...extra] },
    { name: "bun", command: "bun", arguments: ["run", crossRuntimeScript, ...extra] },
    {
      name: "deno",
      command: denoCommand(),
      arguments: ["run", "--allow-read", "--allow-write", "--allow-env", crossRuntimeScript, ...extra],
    },
  ];
  for (const runtime of runtimes) {
    if (skip.has(runtime.name)) continue;
    if (runtime.command === undefined) {
      problems.push(`${runtime.name}: not found (set $DENO, or --skip ${runtime.name})`);
      continue;
    }
    const outcome = run(runtime.command, runtime.arguments);
    if (outcome.status !== 0) {
      problems.push(`${runtime.name}: exit ${outcome.status}`);
      continue;
    }
    results.push(parseChild(runtime.name, outcome.stdout));
  }

  if (!skip.has("native")) {
    const input = `${labelled.flatMap((entry) => entry.requests).join("\n")}\n`;
    const outcome = run(nativePath, [], { input });
    if (outcome.status !== 0) problems.push(`native: exit ${outcome.status}`);
    else {
      const lines = outcome.stdout.split("\n");
      lines.pop();
      const files = new Map<string, string>();
      const total = createHash("sha256");
      let position = 0;
      for (const entry of labelled) {
        const digest = createHash("sha256");
        for (const line of lines.slice(position, position + entry.requests.length)) {
          digest.update(`${line}\n`);
          total.update(`${line}\n`);
        }
        position += entry.requests.length;
        files.set(entry.label, digest.digest("hex"));
      }
      if (position !== lines.length) problems.push(`native: ${lines.length} responses for ${position} requests`);
      results.push({ name: "native", version: "calibra-math-engine-module", cases: lines.length, casesPerSecond: Math.round(lines.length / outcome.seconds), manyCasesPerSecond: undefined, instantiateMicros: undefined, smallestCallMicros: undefined, total: total.digest("hex"), files });
    }
  }

  const reference = results.at(-1);
  for (const result of results) {
    if (reference === undefined) break;
    if (result.total !== reference.total) problems.push(`${result.name}: total ${result.total} differs from ${reference.name}'s ${reference.total}`);
    let shown = 0;
    for (const [label, digest] of reference.files) {
      if (result.files.get(label) !== digest && shown < 5) {
        problems.push(`${result.name}: ${label} differs from ${reference.name}`);
        shown += 1;
      }
    }
  }

  const sha = createHash("sha256").update(readFileSync(wasmPath)).digest("hex");
  console.log(`module  ${sha}`);
  for (const result of results) {
    const batched = result.manyCasesPerSecond === undefined ? "" : `  ${String(result.manyCasesPerSecond).padStart(7)} cases/s batched`;
    const fixed = result.instantiateMicros === undefined ? "" : `  instantiate ${result.instantiateMicros} us, smallest call ${result.smallestCallMicros} us`;
    console.log(`${result.name.padEnd(7)} ${result.total}  ${String(result.cases).padStart(7)} cases  ${String(result.casesPerSecond).padStart(7)} cases/s per call${batched}  (${result.version})${fixed}`);
  }

  if (results.some((result) => result.name === "node") && existsSync(responsesPath)) {
    const verdict = run(cliPath, ["check-responses", responsesPath, ...roots]);
    const summary = verdict.stdout.split("\n").filter((line) => line.startsWith("total") || line.startsWith("FAILED"));
    console.log(`wasm verdicts (corpus rules): ${summary.join("\n")}`);
    if (verdict.status !== 0) problems.push("the corpus verdicts on the WebAssembly responses include failures");
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

if (problems.length > 0) {
  console.error(`FAILED\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`all ${results.length} response streams are byte-identical`);
