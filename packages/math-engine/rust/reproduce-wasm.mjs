#!/usr/bin/env node
// Proves that the WebAssembly build does not depend on where it is made.
//
//   node rust/reproduce-wasm.mjs [--work-dir dir] [--keep] [build-wasm.mjs options...]
//
// Builds the module twice and compares the digests:
//   1. from this checkout, with the caller's CARGO_HOME and CARGO_TARGET_DIR;
//   2. from a copy of this directory at another absolute path, with another
//      target directory and another cargo home (a copy of the first one's
//      registry, so no network is needed; CARGO_NET_OFFLINE is set).
// Exits 1 when the digests differ. The options after the script's own go to
// both builds (for example --no-default-features).

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rustDir = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
let workParent = tmpdir();
let keep = false;
const buildArguments = [];
for (let index = 0; index < argv.length; index += 1) {
  if (argv[index] === "--work-dir") {
    index += 1;
    workParent = resolve(argv[index] ?? ".");
  } else if (argv[index] === "--keep") keep = true;
  else buildArguments.push(argv[index]);
}

const home = process.env.HOME ?? "";
const firstCargoHome = resolve(process.env.CARGO_HOME ?? join(home, ".cargo"));
if (!existsSync(join(firstCargoHome, "registry"))) throw new Error(`no registry under ${firstCargoHome}: build once first`);

function build(label, script, environment, outDir) {
  const result = spawnSync("node", [script, "--out-dir", outDir, "--no-bytes", ...buildArguments], {
    env: { ...process.env, ...environment },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (result.status !== 0) throw new Error(`${label}: the build failed`);
  const digest = readFileSync(join(outDir, "calibra_math_engine.wasm.sha256"), "utf8").split(/\s+/)[0];
  console.log(`${label}: ${digest}`);
  return digest;
}

mkdirSync(workParent, { recursive: true });
const work = mkdtempSync(join(workParent, "calibra-wasm-repro-"));
try {
  const firstTarget = process.env.CARGO_TARGET_DIR ?? join(rustDir, "target");
  const first = build("checkout   ", join(rustDir, "build-wasm.mjs"), { CARGO_HOME: firstCargoHome, CARGO_TARGET_DIR: firstTarget }, join(work, "out-first"));

  const copy = join(work, "elsewhere", "deeper", "rust-copy");
  cpSync(rustDir, copy, {
    recursive: true,
    filter: (source) => !["target", "node_modules"].includes(basename(source)) && !/\.(wasm|sha256)$|bytes\.generated\.ts$/.test(source),
  });
  const secondCargoHome = join(work, "cargo-home-2");
  cpSync(join(firstCargoHome, "registry"), join(secondCargoHome, "registry"), { recursive: true });
  const second = build(
    "other path ",
    join(copy, "build-wasm.mjs"),
    { CARGO_HOME: secondCargoHome, CARGO_TARGET_DIR: join(work, "target-2"), CARGO_NET_OFFLINE: "true" },
    join(work, "out-second"),
  );

  console.log(first === second ? "identical" : "DIFFERENT");
  if (first !== second) {
    console.log(`first copy kept in ${work} for diffing`);
    keep = true;
    process.exitCode = 1;
  }
} finally {
  if (!keep) rmSync(work, { recursive: true, force: true });
}
