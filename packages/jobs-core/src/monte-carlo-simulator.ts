import { Worker } from "node:worker_threads";
import {
  createMathEngineWorker,
  type MathEngine,
  type WorkerLike,
} from "@calibra-facil/math-engine";
import type {
  MonteCarloEngineOutcome,
  MonteCarloRequest,
} from "@calibra-facil/method-definition";

export type MonteCarloSimulator = {
  readonly run: (
    request: MonteCarloRequest,
  ) => Promise<MonteCarloEngineOutcome | undefined>;
  readonly close: () => void;
};

function threadWorker(): WorkerLike {
  const worker = new Worker(
    new URL("./monte-carlo-thread.ts", import.meta.url),
  );
  return {
    postMessage: (message) => worker.postMessage(message),
    addEventListener: (
      type: "message" | "error",
      listener: (event: { readonly data: unknown }) => void,
    ) => {
      worker.on(type, (data: unknown) => listener({ data }));
    },
    terminate: () => {
      void worker.terminate();
    },
  };
}

export function threadSimulator(engine: MathEngine): MonteCarloSimulator {
  const remote = createMathEngineWorker(engine, threadWorker());
  return {
    run: async (request) => (await remote.batch([request]))[0],
    close: () => remote.terminate(),
  };
}
