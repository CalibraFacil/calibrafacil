// Runs a wasm32-wasip1 command (the module) with stdin and stdout passed
// through, under Node, Bun or Deno: `<runtime> oracle/e2e_run-wasi.mjs module.wasm`.
// The same as run-wasi.mjs, except that the imports are taken from
// `wasiImport` where the runtime's `node:wasi` has no `getImportObject` (Bun).
import { readFileSync } from "node:fs";
import { WASI } from "node:wasi";

const wasi = new WASI({ version: "preview1", args: [], env: {}, returnOnExit: true });
const module = new WebAssembly.Module(readFileSync(process.argv[2]));
const imports = typeof wasi.getImportObject === "function" ? wasi.getImportObject() : { wasi_snapshot_preview1: wasi.wasiImport };
const instance = new WebAssembly.Instance(module, imports);
process.exitCode = wasi.start(instance);
