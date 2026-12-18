// A Web Worker's script (Deno, Bun, a browser): the client's worker entry,
// which serves itself when it finds it runs in a worker's global scope.

export { serveMathEngine } from "../../src/worker.ts";
