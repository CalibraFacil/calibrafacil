import { parentPort } from "node:worker_threads";
import { serveMathEngine } from "@calibra-facil/math-engine/worker";

if (parentPort !== null) {
  const port = parentPort;
  serveMathEngine({
    addEventListener: (_type, listener) => {
      port.on("message", (data: unknown) => listener({ data }));
    },
    postMessage: (message) => port.postMessage(message),
  });
}
