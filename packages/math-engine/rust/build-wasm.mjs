#!/usr/bin/env node
// Builds the WebAssembly module reproducibly and writes it to js/.
//
//   node rust/build-wasm.mjs [--no-default-features] [--features a,b]
//                            [--out-dir dir] [--stack-size bytes] [--no-bytes] [--check]
//
// The module is part of the engine's identity (rust/README.md): the same
// sources and the same toolchain must give the same bytes, wherever the
// checkout, the cargo home and the target directory are. What makes that so:
//
//   - the toolchain is the one rust-toolchain.toml pins (the script refuses any
//     other) and the build is `--locked`, so no dependency moves;
//   - every absolute path that rustc could embed (panic locations of the
//     dependencies, which are read from CARGO_HOME) is remapped to a fixed one;
//   - one codegen unit, fat LTO, abort on panic and stripped output are the
//     [profile.release] of Cargo.toml; nothing here adds a timestamp;
//   - flags that would change the output behind the script's back (RUSTFLAGS and
//     its relatives, profile overrides, a wrapper) are removed from the
//     environment of cargo, and the link arguments of .cargo/config.toml are
//     kept because the remapping is passed with --config, which joins them.
//
// No wasm-opt, no post-processing: the file is what the linker wrote.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const TARGET = "wasm32-unknown-unknown";
const PACKAGE = "calibra-math-engine-wasm";
const MODULE_NAME = "calibra_math_engine.wasm";

const rustDir = dirname(fileURLToPath(import.meta.url));

function parseArguments(argv) {
  const options = { features: [], defaultFeatures: true, outDir: join(rustDir, "js"), stackSize: undefined, bytes: true, check: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const value = () => {
      index += 1;
      if (argv[index] === undefined) throw new Error(`${argument} needs a value`);
      return argv[index];
    };
    if (argument === "--no-default-features") options.defaultFeatures = false;
    else if (argument === "--features") options.features.push(...value().split(",").filter(Boolean));
    else if (argument === "--out-dir") options.outDir = resolve(value());
    else if (argument === "--stack-size") options.stackSize = Number(value());
    else if (argument === "--no-bytes") options.bytes = false;
    else if (argument === "--check") options.check = true;
    else throw new Error(`unknown argument ${argument}`);
  }
  if (options.stackSize !== undefined && !(Number.isInteger(options.stackSize) && options.stackSize >= 1024 && options.stackSize % 16 === 0)) {
    throw new Error("--stack-size is a multiple of 16, at least 1024");
  }
  return options;
}

function pinnedChannel() {
  const text = readFileSync(join(rustDir, "rust-toolchain.toml"), "utf8");
  const match = /^channel\s*=\s*"([^"]+)"/m.exec(text);
  if (match === null) throw new Error("rust-toolchain.toml has no channel");
  return match[1];
}

/** The environment cargo gets: the caller's, minus whatever would change the output. */
function cleanEnvironment() {
  const environment = { ...process.env };
  for (const name of Object.keys(environment)) {
    const changesOutput =
      name === "RUSTFLAGS" ||
      name === "CARGO_ENCODED_RUSTFLAGS" ||
      name === "RUSTC_WRAPPER" ||
      name === "RUSTC_WORKSPACE_WRAPPER" ||
      name === "RUSTC_BOOTSTRAP" ||
      name === "CARGO_BUILD_RUSTFLAGS" ||
      name === "CARGO_BUILD_TARGET" ||
      name === "CARGO_BUILD_RUSTC" ||
      name.startsWith("CARGO_PROFILE_") ||
      /^CARGO_TARGET_.+_(RUSTFLAGS|LINKER)$/.test(name) ||
      name === "CARGO_INCREMENTAL" ||
      name === "SOURCE_DATE_EPOCH";
    if (changesOutput) delete environment[name];
  }
  return environment;
}

function run(command, args, environment) {
  const result = spawnSync(command, args, { cwd: rustDir, env: environment, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "inherit"] });
  if (result.error) throw result.error;
  return result;
}

function cargoHome(environment) {
  if (environment.CARGO_HOME) return resolve(environment.CARGO_HOME);
  const home = environment.HOME ?? environment.USERPROFILE;
  if (!home) throw new Error("neither CARGO_HOME nor HOME is set");
  return join(resolve(home), ".cargo");
}

function build(options) {
  const environment = cleanEnvironment();

  const channel = pinnedChannel();
  const version = run("rustc", ["--version"], environment);
  const released = new RegExp(`^rustc ${channel.replaceAll(".", "\\.")} \\([0-9a-f]{9} \\d{4}-\\d{2}-\\d{2}\\)$`);
  if (version.status !== 0 || !released.test(version.stdout.trim())) {
    throw new Error(`the active compiler is "${version.stdout.trim()}": rust-toolchain.toml pins the rustup toolchain ${channel} (a distribution's rustc is not the same bytes); put rustup's cargo first on the PATH`);
  }
  const verbose = run("rustc", ["-vV"], environment).stdout;
  const commit = /^commit-hash: (\w+)/m.exec(verbose)?.[1] ?? "unknown";
  console.error(`toolchain: ${version.stdout.trim()} (commit ${commit})`);

  const targetDir = resolve(environment.CARGO_TARGET_DIR ?? join(rustDir, "target"));
  const remap = [
    `--remap-path-prefix=${cargoHome(environment)}=/build/cargo`,
    `--remap-path-prefix=${targetDir}=/build/target`,
    `--remap-path-prefix=${rustDir}=/build/rust`,
  ];
  const flags = [...remap];
  if (options.stackSize !== undefined) flags.push("-C", `link-arg=-zstack-size=${options.stackSize}`);

  const args = [
    "build",
    "--locked",
    "--release",
    "--package",
    PACKAGE,
    "--target",
    TARGET,
    "--message-format=json-render-diagnostics",
    "--config",
    `target.${TARGET}.rustflags=${JSON.stringify(flags)}`,
  ];
  if (!options.defaultFeatures) args.push("--no-default-features");
  if (options.features.length > 0) args.push("--features", options.features.join(","));

  const result = run("cargo", args, environment);
  if (result.status !== 0) throw new Error(`cargo build failed (exit ${result.status})`);

  const artifacts = [];
  for (const line of result.stdout.split("\n")) {
    if (!line.startsWith("{")) continue;
    const message = JSON.parse(line);
    if (message.reason === "compiler-artifact" && message.package_id.includes(`#${PACKAGE}@`)) {
      artifacts.push(...message.filenames.filter((name) => name.endsWith(".wasm")));
    }
  }
  if (artifacts.length !== 1) throw new Error(`expected one .wasm artifact, cargo reported ${artifacts.length}`);
  return { path: artifacts[0], commit };
}

function writeBytesModule(directory, bytes, digest) {
  const text = [
    "// Generated by rust/build-wasm.mjs from calibra_math_engine.wasm: do not edit, do not commit.",
    `export const WASM_SHA256 = ${JSON.stringify(digest)};`,
    `export const WASM_BASE64 = ${JSON.stringify(Buffer.from(bytes).toString("base64"))};`,
    "",
  ].join("\n");
  writeFileSync(join(directory, "bytes.generated.ts"), text);
  return Buffer.byteLength(text);
}

const options = parseArguments(process.argv.slice(2));
const { path: artifact } = build(options);
const bytes = readFileSync(artifact);
const digest = createHash("sha256").update(bytes).digest("hex");
const pinPath = join(options.outDir, `${MODULE_NAME}.sha256`);

if (options.check) {
  const pinned = existsSync(pinPath) ? readFileSync(pinPath, "utf8").split(/\s+/)[0] : undefined;
  console.log(`rebuilt ${digest}\npinned  ${pinned ?? "(none)"}`);
  process.exit(pinned === digest ? 0 : 1);
}

mkdirSync(options.outDir, { recursive: true });
copyFileSync(artifact, join(options.outDir, MODULE_NAME));
writeFileSync(pinPath, `${digest}  ${MODULE_NAME}\n`);
let generated = "";
if (options.bytes) generated = `, bytes.generated.ts ${writeBytesModule(options.outDir, bytes, digest)} bytes`;
console.log(`${join(options.outDir, MODULE_NAME)}: ${bytes.length} bytes${generated}\nsha256 ${digest}`);
