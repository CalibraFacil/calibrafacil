// Runs the `v1::real` driver built for wasm32-wasip1 under Node's WASI, with
// stdin and stdout passed through: `node oracle/run-wasi.mjs driver.wasm < cases`.
import { readFileSync } from "node:fs";
import { WASI } from "node:wasi";

const wasi = new WASI({ version: "preview1", args: [], env: {}, returnOnExit: true });
const module = new WebAssembly.Module(readFileSync(process.argv[2]));
const instance = new WebAssembly.Instance(module, wasi.getImportObject());
process.exitCode = wasi.start(instance);
