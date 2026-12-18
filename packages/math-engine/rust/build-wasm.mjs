#!/usr/bin/env node
// Builds the WebAssembly module reproducibly and writes it to js/.
//
//   node rust/build-wasm.mjs [--no-default-features] [--features a,b] [--out-dir dir]
//                            [--stack-size bytes] [--max-memory bytes] [--no-bytes]
//                            [--digest-ts file] [--check] [--print-identity]
//
// The module is part of the engine's identity (rust/README.md): the same sources
// and the same toolchain must give the same bytes, wherever the checkout, the
// cargo home and the target directory are. This script does not hope so: it
// refuses to build when anything that could change the bytes behind its back is
// present, and says what.
//
//   - the toolchain is checked against rust/build-pins.json: `rustc -vV` (release,
//     commit hash, LLVM version, host), the sysroot (a rustup toolchain, not a
//     distribution's rustc of the same version, whose LLVM is its own), and a digest of
//     the wasm32-wasip1 libraries and the C library the program is linked with;
//   - every cargo configuration file that cargo would read is found by walking up
//     from this directory to / and in CARGO_HOME; the only one allowed is
//     rust/.cargo/config.toml, which holds the link arguments and is parsed strictly;
//   - cargo and rustc get an environment built from nothing, with an allow-list
//     of variables that cannot change the output (PATH, HOME, the toolchain and
//     cargo homes, the target directory, offline mode and the proxy variables
//     that only say where to download from): RUSTFLAGS and its relatives, profile
//     overrides, wrappers and anything unknown never reach it;
//   - the build is `--locked`, and the checkout, the cargo home, the target
//     directory and the sysroot are remapped to fixed paths; the output is then
//     searched for each of them (and for HOME) and the build fails if one is there;
//   - the module's interface is gated: it imports only the five WASI functions of
//     pins.imports and exports only pins.exports, or nothing is written;
//   - nothing is done to the file after the linker: no wasm-opt, no stripping tool.
//
// Next to the module it writes calibra_math_engine.wasm.sha256 (the pin),
// calibra_math_engine.build.json (the digest, size, toolchain identity and build
// flags, none of which depends on the machine's paths) and, unless --no-bytes,
// the two TypeScript files the loader and the browser bundle read. With
// --digest-ts it also writes the digest as a TypeScript constant to that file:
// the 1.0 client's pin (client/src/module-digest.generated.ts), which it
// verifies the module against before compiling it; the client has no base64
// copy of the module, so it is used with --no-bytes.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const TARGET = "wasm32-wasip1";
const PACKAGE = "calibra-math-engine-module";
const MODULE_NAME = "calibra_math_engine.wasm";
const BUILD_RECORD_NAME = "calibra_math_engine.build.json";

const rustDir = dirname(fileURLToPath(import.meta.url));

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function parseArguments(argv) {
  const options = { features: [], defaultFeatures: true, outDir: join(rustDir, "js"), stackSize: undefined, maxMemory: undefined, bytes: true, digestTs: undefined, check: false, printIdentity: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const value = () => {
      index += 1;
      if (argv[index] === undefined) throw new Error(`${argument} needs a value`);
      return argv[index];
    };
    if (argument === "--") continue;
    if (argument === "--no-default-features") options.defaultFeatures = false;
    else if (argument === "--features") options.features.push(...value().split(",").filter(Boolean));
    else if (argument === "--out-dir") options.outDir = resolve(value());
    else if (argument === "--stack-size") options.stackSize = Number(value());
    else if (argument === "--max-memory") options.maxMemory = Number(value());
    else if (argument === "--no-bytes") options.bytes = false;
    else if (argument === "--digest-ts") options.digestTs = resolve(value());
    else if (argument === "--check") options.check = true;
    else if (argument === "--print-identity") options.printIdentity = true;
    else throw new Error(`unknown argument ${argument}`);
  }
  if (options.stackSize !== undefined && !(Number.isInteger(options.stackSize) && options.stackSize >= 1024 && options.stackSize % 16 === 0)) {
    throw new Error("--stack-size is a multiple of 16, at least 1024");
  }
  if (options.maxMemory !== undefined && !(Number.isInteger(options.maxMemory) && options.maxMemory >= 65536 * 32 && options.maxMemory <= 2 ** 32 && options.maxMemory % 65536 === 0)) {
    throw new Error("--max-memory is a multiple of 65536, from 2 MiB to 4 GiB");
  }
  return options;
}

function refuse(message) {
  throw new Error(`refusing to build: ${message}`);
}

function readPins() {
  return JSON.parse(readFileSync(join(rustDir, "build-pins.json"), "utf8"));
}

function homes() {
  const home = process.env.HOME ?? process.env.USERPROFILE ?? homedir();
  return {
    home: resolve(home),
    cargoHome: resolve(process.env.CARGO_HOME ?? join(home, ".cargo")),
    rustupHome: resolve(process.env.RUSTUP_HOME ?? join(home, ".rustup")),
    targetDir: resolve(process.env.CARGO_TARGET_DIR ?? join(rustDir, "target")),
  };
}

/**
 * The environment cargo gets: built from nothing. A variable is here because it
 * cannot change the bytes, never because it was not known to.
 */
function cleanEnvironment(paths) {
  const environment = {
    PATH: process.env.PATH ?? "",
    HOME: paths.home,
    CARGO_HOME: paths.cargoHome,
    RUSTUP_HOME: paths.rustupHome,
    CARGO_TARGET_DIR: paths.targetDir,
    LC_ALL: "C",
  };
  const passThrough = ["CARGO_NET_OFFLINE", "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy", "SSL_CERT_FILE", "SSL_CERT_DIR", "TMPDIR"];
  for (const name of passThrough) if (process.env[name] !== undefined) environment[name] = process.env[name];
  return environment;
}

function ignoredVariables() {
  const clean = new Set(["PATH", "HOME", "CARGO_HOME", "RUSTUP_HOME", "CARGO_TARGET_DIR", "LC_ALL", "CARGO_NET_OFFLINE", "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy", "SSL_CERT_FILE", "SSL_CERT_DIR", "TMPDIR"]);
  return Object.keys(process.env)
    .filter((name) => !clean.has(name) && /^(CARGO|RUST|RUSTC|RUSTDOC|RUSTUP)/.test(name))
    .sort();
}

/** Every cargo configuration file cargo would read from this directory, and the one that is allowed. */
function foreignCargoConfigs(paths) {
  const allowed = join(rustDir, ".cargo", "config.toml");
  const found = [];
  const note = (file) => {
    if (existsSync(file) && resolve(file) !== allowed) found.push(file);
  };
  for (let directory = rustDir; ; directory = dirname(directory)) {
    note(join(directory, ".cargo", "config.toml"));
    note(join(directory, ".cargo", "config"));
    if (dirname(directory) === directory) break;
  }
  note(join(paths.cargoHome, "config.toml"));
  note(join(paths.cargoHome, "config"));
  if (!existsSync(allowed)) found.push(`${allowed} (missing: it holds the link arguments)`);
  return found;
}

/** The array of strings in `rust/.cargo/config.toml`, which may hold nothing else. */
function workspaceRustflags() {
  const text = readFileSync(join(rustDir, ".cargo", "config.toml"), "utf8");
  const code = text
    .split("\n")
    .map((line) => line.replace(/#.*$/, "").trim())
    .filter((line) => line !== "")
    .join("\n");
  const header = `[target.${TARGET}]\nrustflags = [\n`;
  if (!code.startsWith(header) || !code.endsWith("\n]")) refuse(`rust/.cargo/config.toml is not a [target.${TARGET}] table with one rustflags array of strings, and nothing else`);
  const body = code.slice(header.length, -2);
  if (body.replace(/"[^"\n]*"/g, "").replace(/[,\s]/g, "") !== "") refuse("the rustflags of rust/.cargo/config.toml hold something other than strings");
  const match = [null, body];
  return [...match[1].matchAll(/"([^"\n]*)"/g)].map((entry) => entry[1]);
}

function run(command, args, environment) {
  const result = spawnSync(command, args, { cwd: rustDir, env: environment, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "inherit"] });
  if (result.error) throw result.error;
  return result;
}

function toolchainIdentity(environment) {
  const verbose = run("rustc", ["-vV"], environment);
  if (verbose.status !== 0) refuse(`rustc -vV failed (exit ${verbose.status}); is rustup's cargo first on the PATH?`);
  const get = (name) => new RegExp(`^${name}: (.+)$`, "m").exec(verbose.stdout)?.[1];
  const sysroot = run("rustc", ["--print", "sysroot"], environment).stdout.trim();
  return {
    release: get("release"),
    "commit-hash": get("commit-hash"),
    "llvm-version": get("LLVM version"),
    host: get("host"),
    sysroot,
  };
}

/** A digest of every library the program is linked from: the rlibs of the target and its C library. */
function targetLibrariesDigest(sysroot) {
  const root = join(sysroot, "lib", "rustlib", TARGET, "lib");
  const lines = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory).sort()) {
      const path = join(directory, entry);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(rlib|a|o)$/.test(entry)) lines.push(`${relative(root, path).split(sep).join("/").replace(/-[0-9a-f]{16}\.rlib$/, ".rlib")}\t${sha256(readFileSync(path))}\n`);
    }
  };
  if (!existsSync(root)) refuse(`the toolchain has no ${TARGET} libraries: rustup target add ${TARGET}`);
  walk(root);
  return sha256(lines.join(""));
}

function checkToolchain(pins, environment) {
  const identity = toolchainIdentity(environment);
  const wrong = [];
  for (const key of ["release", "commit-hash", "llvm-version", "host"]) {
    if (identity[key] !== pins.toolchain[key]) wrong.push(`${key} is ${identity[key]}, pinned ${pins.toolchain[key]}`);
  }
  const expectedDirectory = `${pins.toolchain.release}-${pins.toolchain.host}`;
  if (!identity.sysroot.endsWith(`${sep}toolchains${sep}${expectedDirectory}`)) {
    wrong.push(`the sysroot is ${identity.sysroot}, not a rustup toolchain directory ".../toolchains/${expectedDirectory}" (a distribution's rustc of the same version is not the same compiler)`);
  }
  if (wrong.length > 0) refuse(`the toolchain is not the pinned one:\n  ${wrong.join("\n  ")}\n  (rust/build-pins.json; node rust/build-wasm.mjs --print-identity shows this machine's)`);
  const libraries = targetLibrariesDigest(identity.sysroot);
  if (libraries !== pins.targetLibraries) refuse(`the ${TARGET} libraries of the toolchain are not the pinned ones (digest ${libraries}, pinned ${pins.targetLibraries})`);
  return { ...identity, targetLibraries: libraries };
}

function build(options, pins) {
  const paths = homes();
  const environment = cleanEnvironment(paths);

  const foreign = foreignCargoConfigs(paths);
  if (foreign.length > 0) refuse(`cargo would read configuration this build does not control:\n  ${foreign.join("\n  ")}\n  (only rust/.cargo/config.toml is allowed; its settings, source replacement and rustflags included, change the bytes)`);
  const ignored = ignoredVariables();
  if (ignored.length > 0) console.error(`environment not passed on to cargo: ${ignored.join(", ")}`);

  const toolchain = checkToolchain(pins, environment);
  console.error(`toolchain: rustc ${toolchain.release} (${toolchain["commit-hash"].slice(0, 9)}), LLVM ${toolchain["llvm-version"]}, ${toolchain.host}`);

  const remaps = [
    [paths.cargoHome, "/build/cargo", "$CARGO_HOME"],
    [rustDir, "/build/rust", "$CHECKOUT"],
    [paths.targetDir, "/build/target", "$CARGO_TARGET_DIR"],
    [toolchain.sysroot, "/build/sysroot", "$SYSROOT"],
  ];
  const configured = workspaceRustflags();
  const extra = [];
  if (options.stackSize !== undefined) extra.push("-C", `link-arg=-zstack-size=${options.stackSize}`);
  if (options.maxMemory !== undefined) extra.push("-C", `link-arg=--max-memory=${options.maxMemory}`);
  const flags = [...remaps.map(([from, to]) => `--remap-path-prefix=${from}=${to}`), ...extra];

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
    if (message.reason === "compiler-artifact" && message.package_id.includes(`#${PACKAGE}@`) && typeof message.executable === "string") artifacts.push(message.executable);
  }
  if (artifacts.length !== 1 || !artifacts[0].endsWith(".wasm")) throw new Error(`expected one .wasm executable, cargo reported ${artifacts.length}`);

  const placeholders = (flag) => remaps.reduce((text, [from, , name]) => text.replace(`--remap-path-prefix=${from}=`, `--remap-path-prefix=${name}=`), flag);
  return {
    path: artifacts[0],
    toolchain,
    paths,
    flags: [...configured, ...flags.map(placeholders)],
    features: { default: options.defaultFeatures, list: options.features },
  };
}

function leb(bytes, start) {
  let value = 0;
  let shift = 0;
  let at = start;
  for (;;) {
    const byte = bytes[at];
    at += 1;
    value += (byte & 0x7f) * 2 ** shift;
    if ((byte & 0x80) === 0) return [value, at];
    shift += 7;
  }
}

function signedLeb(bytes, start) {
  let value = 0;
  let shift = 0;
  let at = start;
  for (;;) {
    const byte = bytes[at];
    at += 1;
    value += (byte & 0x7f) * 2 ** shift;
    shift += 7;
    if ((byte & 0x80) === 0) return [byte & 0x40 ? value - 2 ** shift : value, at];
  }
}

/** What the gate and the record need to know of the module, read from the bytes. */
function inspect(bytes) {
  const module = new WebAssembly.Module(bytes);
  const imports = WebAssembly.Module.imports(module).map((entry) => ({ module: entry.module, name: entry.name, kind: entry.kind }));
  const exports = WebAssembly.Module.exports(module).map((entry) => ({ name: entry.name, kind: entry.kind }));
  let memory;
  let stackPointer;
  let at = 8;
  while (at < bytes.length) {
    const id = bytes[at];
    const [size, bodyStart] = leb(bytes, at + 1);
    if (id === 5) {
      let [count, cursor] = leb(bytes, bodyStart);
      if (count !== 1) throw new Error(`the module has ${count} memories`);
      const flags = bytes[cursor];
      cursor += 1;
      let initial;
      [initial, cursor] = leb(bytes, cursor);
      let maximum;
      if (flags & 1) [maximum] = leb(bytes, cursor);
      memory = { initialPages: initial, maximumPages: maximum };
    } else if (id === 6) {
      const [, cursor] = leb(bytes, bodyStart);
      if (bytes[cursor] !== 0x7f || bytes[cursor + 1] !== 1 || bytes[cursor + 2] !== 0x41) throw new Error("the first global is not a mutable i32 initialised by a constant (the stack pointer)");
      [stackPointer] = signedLeb(bytes, cursor + 3);
    }
    at = bodyStart + size;
  }
  return { imports, exports, memory, stackPointer };
}

function gate(inspection, pins, expected) {
  const problems = [];
  const names = inspection.imports.map((entry) => entry.name).sort();
  if (inspection.imports.some((entry) => entry.module !== pins.importModule || entry.kind !== "function")) problems.push(`imports outside ${pins.importModule}: ${inspection.imports.map((entry) => `${entry.module}.${entry.name} (${entry.kind})`).join(", ")}`);
  const extraImports = names.filter((name) => !pins.imports.includes(name));
  if (extraImports.length > 0) problems.push(`imports beyond the five: ${extraImports.join(", ")}`);
  const extraExports = inspection.exports.map((entry) => entry.name).filter((name) => !pins.exports.includes(name));
  if (extraExports.length > 0) problems.push(`exports beyond ${pins.exports.join(", ")}: ${extraExports.join(", ")}`);
  for (const needed of ["_start", "memory"]) if (!inspection.exports.some((entry) => entry.name === needed)) problems.push(`no export ${needed}`);
  if (inspection.memory?.maximumPages !== expected.maximumPages) problems.push(`the memory maximum is ${inspection.memory?.maximumPages} pages, the link arguments say ${expected.maximumPages}`);
  if (inspection.stackPointer !== expected.stackBytes) problems.push(`the stack is ${inspection.stackPointer} bytes, the link arguments say ${expected.stackBytes}`);
  if (problems.length > 0) throw new Error(`the module does not meet its interface; nothing was written:\n  ${problems.join("\n  ")}`);
}

function lastFlagValue(flags, prefix) {
  let value;
  for (const flag of flags) if (flag.startsWith(`link-arg=${prefix}`)) value = Number(flag.slice(`link-arg=${prefix}`.length));
  return value;
}

function assertNoPaths(bytes, paths, toolchain) {
  const buffer = Buffer.from(bytes);
  const places = { "the checkout": rustDir, "the cargo home": paths.cargoHome, "the target directory": paths.targetDir, "the sysroot": toolchain.sysroot, "the rustup home": paths.rustupHome, "the home directory": paths.home };
  const found = Object.entries(places).filter(([, path]) => path.length > 1 && buffer.includes(Buffer.from(path)));
  if (found.length > 0) throw new Error(`the module contains the path of ${found.map(([name, path]) => `${name} (${path})`).join(", ")}: a remapping is missing`);
}

function writeDigestModule(directory, digest) {
  writeFileSync(join(directory, "digest.generated.ts"), ["// Generated by rust/build-wasm.mjs: the SHA-256 of js/calibra_math_engine.wasm. Committed with the pin.", `export const MODULE_SHA256 = ${JSON.stringify(digest)};`, ""].join("\n"));
}

function writeClientDigest(file, digest) {
  const text = [
    "// Generated by rust/build-wasm.mjs (--digest-ts): the SHA-256 of client/wasm/calibra_math_engine.wasm, which loadMathEngine",
    "// verifies the module's bytes against before compiling them. Committed with the module; rebuilt and compared by wasm:client:check.",
    `export const MODULE_SHA256 = ${JSON.stringify(digest)};`,
    "",
  ].join("\n");
  writeFileSync(file, text);
}

function writeBytesModule(directory, bytes) {
  const text = ["// Generated by rust/build-wasm.mjs from calibra_math_engine.wasm: do not edit, do not commit.", `export const WASM_BASE64 = ${JSON.stringify(Buffer.from(bytes).toString("base64"))};`, ""].join("\n");
  writeFileSync(join(directory, "bytes.generated.ts"), text);
  return Buffer.byteLength(text);
}

const options = parseArguments(process.argv.slice(2));
const pins = readPins();

if (options.printIdentity) {
  const paths = homes();
  const identity = toolchainIdentity(cleanEnvironment(paths));
  console.log(JSON.stringify({ ...identity, targetLibraries: targetLibrariesDigest(identity.sysroot) }, null, 2));
  process.exit(0);
}

const built = build(options, pins);
const bytes = readFileSync(built.path);
const digest = sha256(bytes);
const inspection = inspect(bytes);
const stackBytes = lastFlagValue(built.flags, "-zstack-size=");
const maximumBytes = lastFlagValue(built.flags, "--max-memory=");
gate(inspection, pins, { stackBytes, maximumPages: maximumBytes / 65536 });
assertNoPaths(bytes, built.paths, built.toolchain);

const record = {
  module: MODULE_NAME,
  sha256: digest,
  bytes: bytes.length,
  target: TARGET,
  package: PACKAGE,
  toolchain: { release: built.toolchain.release, "commit-hash": built.toolchain["commit-hash"], "llvm-version": built.toolchain["llvm-version"], host: built.toolchain.host, targetLibraries: built.toolchain.targetLibraries },
  rustflags: built.flags,
  features: built.features,
  cargoLock: sha256(readFileSync(join(rustDir, "Cargo.lock"))),
  imports: inspection.imports.map((entry) => `${entry.module}.${entry.name}`).sort(),
  exports: inspection.exports.map((entry) => entry.name).sort(),
  memory: { initialPages: inspection.memory.initialPages, maximumPages: inspection.memory.maximumPages },
  stackBytes: inspection.stackPointer,
};

const pinPath = join(options.outDir, `${MODULE_NAME}.sha256`);
if (options.check) {
  const pinned = existsSync(pinPath) ? readFileSync(pinPath, "utf8").split(/\s+/)[0] : undefined;
  console.log(`rebuilt ${digest}\npinned  ${pinned ?? "(none)"}`);
  let same = pinned === digest;
  const recordPath = join(options.outDir, BUILD_RECORD_NAME);
  if (existsSync(recordPath)) {
    const sameRecord = readFileSync(recordPath, "utf8") === `${JSON.stringify(record, null, 2)}\n`;
    console.log(`build record ${sameRecord ? "identical" : "DIFFERENT"}`);
    same &&= sameRecord;
  }
  if (options.digestTs !== undefined) {
    const constant = existsSync(options.digestTs) ? /MODULE_SHA256 = "([0-9a-f]{64})"/.exec(readFileSync(options.digestTs, "utf8"))?.[1] : undefined;
    console.log(`${relative(process.cwd(), options.digestTs)} ${constant === digest ? "pins it" : `pins ${constant ?? "nothing"}`}`);
    same &&= constant === digest;
  }
  const committed = join(options.outDir, MODULE_NAME);
  if (existsSync(committed)) {
    const sameBytes = sha256(readFileSync(committed)) === digest;
    console.log(`${MODULE_NAME} in ${relative(process.cwd(), options.outDir) || "."} ${sameBytes ? "is these bytes" : "is OTHER bytes"}`);
    same &&= sameBytes;
  }
  process.exit(same ? 0 : 1);
}

mkdirSync(options.outDir, { recursive: true });
copyFileSync(built.path, join(options.outDir, MODULE_NAME));
chmodSync(join(options.outDir, MODULE_NAME), 0o644);
writeFileSync(pinPath, `${digest}  ${MODULE_NAME}\n`);
writeFileSync(join(options.outDir, BUILD_RECORD_NAME), `${JSON.stringify(record, null, 2)}\n`);
let generated = "";
if (options.digestTs !== undefined) {
  writeClientDigest(options.digestTs, digest);
  generated += `, ${relative(process.cwd(), options.digestTs)}`;
}
if (options.bytes) {
  writeDigestModule(options.outDir, digest);
  generated += `, digest.generated.ts, bytes.generated.ts ${writeBytesModule(options.outDir, bytes)} bytes`;
}
console.log(`${join(options.outDir, MODULE_NAME)}: ${bytes.length} bytes${generated}\nsha256 ${digest}`);
