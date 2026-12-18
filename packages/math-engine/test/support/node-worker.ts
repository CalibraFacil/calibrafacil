// The worker entry under Node, whose worker_threads have a `parentPort`
// instead of a Web Worker's global scope: the same `serveMathEngine`.

import { parentPort } from "node:worker_threads";

import { serveMathEngine } from "../../src/worker.ts";

const port = parentPort;
if (port !== null) {
  serveMathEngine({
    addEventListener: (_type, listener) => port.on("message", (data: unknown) => listener({ data })),
    postMessage: (message, transfer) => port.postMessage(message, transfer.filter((item): item is ArrayBuffer => item instanceof ArrayBuffer)),
  });
}
