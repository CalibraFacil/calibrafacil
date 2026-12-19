#!/usr/bin/env node
// Proves that the WebAssembly build does not depend on where it is made, and
// that it refuses to be made where it could drift.
//
//   node rust/reproduce-wasm.mjs [--work-dir dir] [--keep] [--pinned dir] [build-wasm.mjs options...]
//
// Builds the module and compares the digests, and the build records (which hold
// the toolchain identity and the build flags) too:
//   1. from this checkout, with the caller's cargo home and target directory;
//   2. from a copy of this directory at another, deeper absolute path, with
//      another target directory and another cargo home (a copy of the first one's
//      registry, so no network is needed; CARGO_NET_OFFLINE is set);
//   3. from this checkout again, with another rustup home (a directory of
//      symlinks to the same toolchain: the toolchain is the same bytes, its path
//      is not) and the environment of a hostile shell: RUSTFLAGS and its
//      relatives, a rustc wrapper, profile overrides, a target override, a
//      jobs setting and an incremental setting, none of which may reach cargo.
// Then shows that the build refuses, quickly and without compiling anything:
//   4. with a cargo configuration file in a parent directory of the checkout;
//   5. with one in the cargo home;
//   6. with a toolchain that is not the pinned one (a pins file whose commit
//      hash is another);
// and that it refuses to write a module whose interface is wider than pinned:
//   7. a pins file that lists one import and one export fewer than the module
//      has (so the module "imports beyond the five" and "exports beyond"): the
//      build compiles, finds it, and writes nothing.
// With --pinned dir, the first build is also compared with the module committed
// in that directory (its .wasm, .sha256 and build record: the package's wasm/),
// so that what the repository ships is shown to be what this source builds.
// Exits 1 when the digests differ, the committed module is not the rebuilt one,
// or a refusal does not happen. The options after the script's own go to every
// build (for example --stack-size or --max-memory for a variant).
//
// The work directory (copies of this directory and of the cargo registry, three
// target directories) is under the system's temporary directory unless
// --work-dir says where, and is removed at the end unless --keep.
//
// Not covered: another operating system or CPU architecture. The toolchain
// identity pins the host (x86_64-unknown-linux-gnu), and the build refuses any
// other, so a module built there is not claimed to be these bytes.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rustDir = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
let workParent = tmpdir();
let keep = false;
let pinnedDir;
const buildArguments = [];
for (let index = 0; index < argv.length; index += 1) {
  if (argv[index] === "--work-dir") {
    index += 1;
    workParent = resolve(argv[index] ?? ".");
  } else if (argv[index] === "--keep") keep = true;
  else if (argv[index] === "--pinned") {
    index += 1;
    pinnedDir = resolve(argv[index] ?? ".");
  }
  else buildArguments.push(argv[index]);
}

const home = process.env.HOME ?? "";
const firstCargoHome = resolve(process.env.CARGO_HOME ?? join(home, ".cargo"));
const firstRustupHome = resolve(process.env.RUSTUP_HOME ?? join(home, ".rustup"));
if (!existsSync(join(firstCargoHome, "registry"))) throw new Error(`no registry under ${firstCargoHome}: build once first`);

function attempt(script, environment, outDir) {
  return spawnSync("node", [script, "--out-dir", outDir, ...buildArguments], {
    env: { ...process.env, ...environment },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function build(label, script, environment, outDir) {
  const result = attempt(script, environment, outDir);
  if (result.status !== 0) {
    console.error(result.stderr.split("\n").slice(-12).join("\n"));
    throw new Error(`${label}: the build failed`);
  }
  const digest = readFileSync(join(outDir, "calibra_math_engine.wasm.sha256"), "utf8").split(/\s+/)[0];
  const record = readFileSync(join(outDir, "calibra_math_engine.build.json"), "utf8");
  console.log(`${label}: ${digest}`);
  return { digest, record, stderr: result.stderr };
}

const problems = [];
function expectRefusal(label, result, pattern, startedAt, mayCompile = false) {
  const seconds = (performance.now() - startedAt) / 1000;
  const said = result.stderr;
  const ok = result.status !== 0 && pattern.test(said) && (mayCompile || !/Compiling /.test(said));
  console.log(`${label}: ${ok ? "refused" : "NOT REFUSED"} in ${seconds.toFixed(2)} s${ok ? "" : `\n${said.split("\n").slice(-8).join("\n")}`}`);
  if (ok) console.log(`    ${(said.split("\n").find((line) => /^Error: (refusing to build|the module does not meet)/.test(line)) ?? "").trim()}`);
  else problems.push(`${label} was not refused`);
}

mkdirSync(workParent, { recursive: true });
const work = mkdtempSync(join(workParent, "calibra-wasm-repro-"));
try {
  const firstTarget = process.env.CARGO_TARGET_DIR ?? join(rustDir, "target");
  const first = build("1 checkout            ", join(rustDir, "build-wasm.mjs"), { CARGO_HOME: firstCargoHome, CARGO_TARGET_DIR: firstTarget }, join(work, "out-first"));

  const copy = join(work, "elsewhere", "deeper", "rust-copy");
  cpSync(rustDir, copy, {
    recursive: true,
    filter: (source) => !["target", "node_modules", "__pycache__"].includes(basename(source)) && !/\.(wasm|sha256)$/.test(source),
  });
  const secondCargoHome = join(work, "cargo-home-2");
  cpSync(join(firstCargoHome, "registry"), join(secondCargoHome, "registry"), { recursive: true });
  const secondEnvironment = { CARGO_HOME: secondCargoHome, CARGO_TARGET_DIR: join(work, "target-2"), CARGO_NET_OFFLINE: "true" };
  const second = build("2 other path         ", join(copy, "build-wasm.mjs"), secondEnvironment, join(work, "out-second"));

  const rustupHome = join(work, "rustup-home-3");
  mkdirSync(rustupHome, { recursive: true });
  for (const entry of readdirSync(firstRustupHome)) symlinkSync(join(firstRustupHome, entry), join(rustupHome, entry));
  const hostile = {
    CARGO_HOME: firstCargoHome,
    CARGO_TARGET_DIR: join(work, "target-3"),
    RUSTUP_HOME: rustupHome,
    RUSTFLAGS: "-C opt-level=1 -C target-cpu=native",
    CARGO_ENCODED_RUSTFLAGS: "-Copt-level=1",
    CARGO_BUILD_RUSTFLAGS: "-C opt-level=1",
    CARGO_TARGET_WASM32_WASIP1_RUSTFLAGS: "-C opt-level=1",
    RUSTC_WRAPPER: "/bin/false",
    RUSTC_WORKSPACE_WRAPPER: "/bin/false",
    RUSTC_BOOTSTRAP: "1",
    CARGO_PROFILE_RELEASE_OPT_LEVEL: "1",
    CARGO_PROFILE_RELEASE_LTO: "off",
    CARGO_PROFILE_RELEASE_PANIC: "unwind",
    CARGO_BUILD_TARGET: "x86_64-unknown-linux-gnu",
    CARGO_BUILD_JOBS: "1",
    CARGO_INCREMENTAL: "1",
    CARGO_BUILD_RUSTC: "/bin/false",
    RUSTC: "/bin/false",
    RUSTUP_TOOLCHAIN: "stable",
    SOURCE_DATE_EPOCH: "1",
    CARGO_NET_OFFLINE: "true",
  };
  const third = build("3 hostile environment", join(rustDir, "build-wasm.mjs"), hostile, join(work, "out-third"));

  const identical = first.digest === second.digest && first.digest === third.digest;
  const sameRecords = first.record === second.record && first.record === third.record;
  console.log(identical ? "digests identical" : "digests DIFFERENT");
  console.log(sameRecords ? "build records identical (toolchain identity and flags do not depend on the machine's paths)" : "build records DIFFERENT");
  if (!identical || !sameRecords) {
    console.log(`copies kept in ${work} for diffing`);
    keep = true;
    problems.push("the builds differ");
  }
  if (!/environment not passed on to cargo: .*RUSTFLAGS/.test(third.stderr)) problems.push("the build did not say which variables it kept from cargo");

  if (pinnedDir !== undefined) {
    const pinnedDigest = readFileSync(join(pinnedDir, "calibra_math_engine.wasm.sha256"), "utf8").split(/\s+/)[0];
    const pinnedRecord = readFileSync(join(pinnedDir, "calibra_math_engine.build.json"), "utf8");
    const committedBytes = readFileSync(join(pinnedDir, "calibra_math_engine.wasm"));
    const rebuiltBytes = readFileSync(join(work, "out-first", "calibra_math_engine.wasm"));
    const sameDigest = pinnedDigest === first.digest;
    const sameRecord = pinnedRecord === first.record;
    const sameBytes = Buffer.compare(committedBytes, rebuiltBytes) === 0;
    console.log(`committed in ${pinnedDir}: ${pinnedDigest} (${sameDigest && sameBytes ? "the rebuilt module, byte for byte" : "NOT the rebuilt module"}; build record ${sameRecord ? "identical" : "DIFFERENT"})`);
    if (!sameDigest || !sameBytes) problems.push("the committed module is not what this source builds");
    if (!sameRecord) problems.push("the committed build record is not the rebuilt one");
  }

  const parentConfigDirectory = join(work, "elsewhere", ".cargo");
  mkdirSync(parentConfigDirectory, { recursive: true });
  writeFileSync(join(parentConfigDirectory, "config.toml"), '[build]\nrustflags = ["-C", "opt-level=2"]\n');
  let started = performance.now();
  expectRefusal("4 parent cargo config  ", attempt(join(copy, "build-wasm.mjs"), secondEnvironment, join(work, "out-fourth")), /elsewhere\/\.cargo\/config\.toml/, started);
  rmSync(parentConfigDirectory, { recursive: true, force: true });

  writeFileSync(join(secondCargoHome, "config.toml"), '[source.crates-io]\nreplace-with = "vendored"\n[source.vendored]\ndirectory = "/nonexistent"\n');
  started = performance.now();
  expectRefusal("5 cargo home config    ", attempt(join(copy, "build-wasm.mjs"), secondEnvironment, join(work, "out-fifth")), /cargo-home-2\/config\.toml/, started);
  rmSync(join(secondCargoHome, "config.toml"));

  const pins = JSON.parse(readFileSync(join(copy, "build-pins.json"), "utf8"));
  pins.toolchain["commit-hash"] = "0".repeat(40);
  writeFileSync(join(copy, "build-pins.json"), `${JSON.stringify(pins, null, 2)}\n`);
  started = performance.now();
  expectRefusal("6 another toolchain    ", attempt(join(copy, "build-wasm.mjs"), secondEnvironment, join(work, "out-sixth")), /the toolchain is not the pinned one[\s\S]*commit-hash/, started);

  const wider = JSON.parse(readFileSync(join(rustDir, "build-pins.json"), "utf8"));
  wider.imports = wider.imports.filter((name) => name !== "proc_exit");
  wider.exports = wider.exports.filter((name) => name !== "__main_void");
  writeFileSync(join(copy, "build-pins.json"), `${JSON.stringify(wider, null, 2)}\n`);
  started = performance.now();
  const sevenOut = join(work, "out-seventh");
  const seventh = attempt(join(copy, "build-wasm.mjs"), secondEnvironment, sevenOut);
  expectRefusal("7 a wider interface   ", seventh, /imports beyond the five: proc_exit[\s\S]*exports beyond[^\n]*__main_void/, started, true);
  if (existsSync(join(sevenOut, "calibra_math_engine.wasm")) || existsSync(join(sevenOut, "calibra_math_engine.wasm.sha256"))) problems.push("7 wrote a module that does not meet its interface");

  if (problems.length > 0) {
    console.log(`FAILED:\n  ${problems.join("\n  ")}`);
    process.exitCode = 1;
  } else console.log("reproducible, and the build refuses where it could drift");
} finally {
  if (!keep) rmSync(work, { recursive: true, force: true });
}
