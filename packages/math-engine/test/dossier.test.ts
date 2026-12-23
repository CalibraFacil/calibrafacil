// The repository against the validation dossier of this engine version
// (validation/math-engine/v<version>/manifest.json): a release that changes the
// module, the version, the toolchain or the oracle's corpus without a dossier
// that says so fails here.
//
// It checks that the dossier of the package's version exists; that the
// package, the Rust workspace, the manifest and the dossier's source name the
// same engine version and the client the same contract version; that the
// committed module is the bytes the manifest pins (SHA-256 and size), which the
// client's constant and the build record pin too; that the build record's
// toolchain and Cargo.lock digest are the manifest's; that the engine's
// non-test sources have the digest the manifest cites them by; and that the oracle's
// cases and expected answers have the counts the manifest states, file by file,
// with every withheld second-order assessment a case of the corpus.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { PINNED_MODULE_SHA256 } from "../src/index.ts";
import { CONTRACT_VERSION } from "../src/protocol.ts";

const here = dirname(fileURLToPath(import.meta.url));
const packageDir = join(here, "..");
const repositoryDir = join(packageDir, "..", "..");
const oracleDir = join(packageDir, "rust", "oracle");

function record(value: unknown, what: string): Record<string, unknown> {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value), `${what} is an object`);
  return Object.fromEntries(Object.entries(value));
}

function text(value: unknown, what: string): string {
  assert.equal(typeof value, "string", `${what} is text`);
  return String(value);
}

function count(value: unknown, what: string): number {
  assert.ok(typeof value === "number" && Number.isSafeInteger(value) && value >= 0, `${what} is a count`);
  return Number(value);
}

function json(path: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  return record(parsed, path);
}

const sha256 = (bytes: Uint8Array | string): string => createHash("sha256").update(bytes).digest("hex");

const packageVersion = text(json(join(packageDir, "package.json")).version, "package.json version");
const dossierDir = join(repositoryDir, "validation", "math-engine", `v${packageVersion}`);
const manifestPath = join(dossierDir, "manifest.json");

function lineCount(path: string): number {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line !== "").length;
}

function jsonl(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory).toSorted()) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) found.push(...jsonl(path));
    else if (entry.endsWith(".jsonl")) found.push(path);
  }
  return found;
}

test("this engine version has a dossier with a manifest", () => {
  assert.ok(existsSync(join(dossierDir, "dossier.tex")), `${relative(repositoryDir, dossierDir)}/dossier.tex`);
  assert.ok(existsSync(manifestPath), relative(repositoryDir, manifestPath));
});

test("the package, the Rust workspace, the manifest and the dossier name one engine version and one contract version", () => {
  const manifest = json(manifestPath);
  assert.equal(manifest.engineVersion, packageVersion);
  const cargo = readFileSync(join(packageDir, "rust", "Cargo.toml"), "utf8");
  const workspaceVersion = /\[workspace\.package\][^[]*?\nversion = "([^"]+)"/.exec(cargo)?.[1];
  assert.equal(workspaceVersion, packageVersion, "rust/Cargo.toml [workspace.package] version");
  assert.equal(manifest.contractVersion, CONTRACT_VERSION);
  const tex = readFileSync(join(dossierDir, "dossier.tex"), "utf8");
  assert.ok(tex.includes(`\\newcommand{\\engineVersion}{${packageVersion}}`), "dossier.tex defines \\engineVersion as this version");
  assert.ok(tex.includes(`\\newcommand{\\contractVersion}{${CONTRACT_VERSION}}`), "dossier.tex defines \\contractVersion");
});

test("the committed module is the one the manifest pins, and the client and the build record pin it too", () => {
  const manifest = json(manifestPath);
  const module = record(manifest.module, "manifest.module");
  const wasmPath = join(repositoryDir, text(module.path, "module.path"));
  const bytes = new Uint8Array(readFileSync(wasmPath));
  const digest = text(module.sha256, "module.sha256");
  assert.equal(sha256(bytes), digest, "SHA-256 of the committed module");
  assert.equal(bytes.length, count(module.bytes, "module.bytes"), "size of the committed module");
  assert.equal(PINNED_MODULE_SHA256, digest, "the client's pinned digest (src/module-digest.generated.ts)");
  assert.equal(readFileSync(`${wasmPath}.sha256`, "utf8").split(/\s+/)[0], digest, "wasm/calibra_math_engine.wasm.sha256");
  const build = json(join(dirname(wasmPath), "calibra_math_engine.build.json"));
  assert.equal(build.sha256, digest, "the build record's digest");
  assert.equal(build.bytes, bytes.length, "the build record's size");
  assert.deepEqual(build.toolchain, manifest.toolchain, "the toolchain that built it");
  assert.equal(build.cargoLock, manifest.cargoLock, "the Cargo.lock it was built from");
  assert.equal(sha256(readFileSync(join(packageDir, "rust", "Cargo.lock"))), manifest.cargoLock, "rust/Cargo.lock is that file");
  const tex = readFileSync(join(dossierDir, "dossier.tex"), "utf8");
  assert.ok(tex.includes(`\\newcommand{\\moduleSha}{${digest}}`), "dossier.tex defines \\moduleSha as the pinned digest");
});

test("the engine's sources have the digest the manifest and the dossier cite them by", (context) => {
  const manifest = json(manifestPath);
  if (manifest.source === undefined) return context.skip("this version's dossier cites no digest of its sources");
  const source = record(manifest.source, "manifest.source");
  const root = join(repositoryDir, text(source.path, "source.path"));
  const files = [".cargo/config.toml", "Cargo.lock", "Cargo.toml", "build-pins.json", "rust-toolchain.toml"];
  const walk = (directory: string): void => {
    for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
      const path = `${directory}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name !== "tests" && entry.name !== "probe") walk(path);
      } else if (entry.name === "Cargo.toml" || (/\.rs$/.test(entry.name) && !/^(tests|test_support)\.rs$/.test(entry.name))) {
        files.push(path);
      }
    }
  };
  walk("crates");
  const listing = files
    .toSorted((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
    .map((path) => `${sha256(readFileSync(join(root, path)))}  ${path}\n`)
    .join("");
  const digest = text(source.sha256, "source.sha256");
  assert.equal(files.length, count(source.files, "source.files"));
  assert.equal(sha256(listing), digest, "SHA-256 of the listing of the sources");
  const tex = readFileSync(join(dossierDir, "dossier.tex"), "utf8");
  assert.ok(tex.includes(`\\newcommand{\\sourceDigest}{${digest}}`), "dossier.tex defines \\sourceDigest as that digest");
});

test("the oracle's corpus has the counts the manifest states, file by file", () => {
  const oracle = record(json(manifestPath).oracle, "manifest.oracle");
  const files = record(oracle.files, "manifest.oracle.files");
  const found: Record<string, number> = {};
  for (const path of jsonl(join(oracleDir, "cases"))) {
    const name = relative(join(oracleDir, "cases"), path);
    const expected = join(oracleDir, "expected", name);
    if (!existsSync(expected)) continue;
    const cases = lineCount(path);
    assert.equal(lineCount(expected), cases, `expected/${name} answers every line of cases/${name}`);
    found[name] = cases;
  }
  assert.deepEqual(
    found,
    Object.fromEntries(Object.entries(files).map(([name, value]) => [name, count(value, `oracle.files.${name}`)])),
  );
  const total = Object.values(found).reduce((sum, value) => sum + value, 0);
  assert.equal(total, count(oracle.requests, "oracle.requests"));
  assert.equal(lineCount(join(oracleDir, "e2e_monte_carlo.jsonl")), count(oracle.monteCarloRequests, "oracle.monteCarloRequests"));
});

test("every withheld second-order assessment the manifest lists is an assessment of the corpus", () => {
  const withheld = record(record(json(manifestPath).oracle, "manifest.oracle").secondOrderWithheld, "oracle.secondOrderWithheld");
  const ids = withheld.ids;
  assert.ok(Array.isArray(ids));
  const assessed = new Set<string>();
  for (const name of ["second-order-stability.jsonl", "published-second-order-stability.jsonl", "sources-second-order-stability.jsonl"]) {
    for (const line of readFileSync(join(oracleDir, "expected", name), "utf8").split("\n")) {
      if (line === "") continue;
      assessed.add(text(record(JSON.parse(line), name).id, `${name} id`));
    }
  }
  assert.equal(ids.length, count(withheld.count, "secondOrderWithheld.count"));
  assert.equal(count(withheld.precision, "precision") + count(withheld.overflow, "overflow"), ids.length);
  assert.equal(assessed.size, count(withheld.assessments, "secondOrderWithheld.assessments"));
  for (const id of ids) assert.ok(assessed.has(text(id, "withheld id")), `${String(id)} has a second-order assessment in the oracle`);
});

test("the ledger of published examples has the counts the manifest states, source by source", () => {
  const stated = record(record(json(manifestPath).ledger, "manifest.ledger").sources, "manifest.ledger.sources");
  const ledger = record(json(join(packageDir, "test", "ledger", "ledger.json")), "ledger.json");
  const examples = ledger.examples;
  assert.ok(Array.isArray(examples));
  const found: Record<string, Record<string, number>> = {};
  const add = (tally: Record<string, number>, key: string): void => {
    tally[key] = (tally[key] ?? 0) + 1;
  };
  for (const example of examples) {
    const entry = record(example, "ledger example");
    const source = text(entry.source, "ledger example source");
    const tally = (found[source] ??= { examples: 0, checks: 0, reproduced: 0, defect: 0, unexplained: 0 });
    add(tally, "examples");
    const checks = entry.checks;
    assert.ok(Array.isArray(checks));
    for (const check of checks) {
      add(tally, "checks");
      add(tally, text(record(check, "ledger check").outcome, "ledger check outcome"));
    }
  }
  assert.deepEqual(
    found,
    Object.fromEntries(
      Object.entries(stated).map(([source, counts]) => [
        source,
        Object.fromEntries(Object.entries(record(counts, `ledger.sources.${source}`)).map(([key, value]) => [key, count(value, `${source}.${key}`)])),
      ]),
    ),
  );
});
