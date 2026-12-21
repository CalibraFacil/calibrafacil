import {
  createMathEngineWorker,
  type MathEngine,
  type MathEngineAsync,
  type WorkerLike,
} from "@calibra-facil/math-engine";
import type {
  MethodEngine,
  MonteCarloEngineOutcome,
  MonteCarloRequest,
} from "@calibra-facil/method-definition";

import { methodEngine } from "./method-engine";

export type MonteCarloRunner = (
  requests: readonly MonteCarloRequest[],
) => Promise<Array<MonteCarloEngineOutcome | undefined>>;

export function inThreadMonteCarloRunner(
  engine: MethodEngine,
): MonteCarloRunner {
  return async (requests) =>
    requests.map((request) => engine.batch([request])[0]);
}

export function workerMonteCarloRunner(
  engine: MathEngine,
  createWorker: () => WorkerLike,
): MonteCarloRunner {
  let remote: MathEngineAsync | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  return (requests) => {
    const run = queue.then(async () => {
      remote ??= createMathEngineWorker(engine, createWorker());
      const outcomes: Array<MonteCarloEngineOutcome | undefined> = [];
      for (const request of requests) {
        const [outcome] = await remote.batch([request]);
        outcomes.push(outcome);
      }
      return outcomes;
    });
    queue = run.catch(() => {
      remote?.terminate();
      remote = undefined;
    });
    return run;
  };
}

let installed: MonteCarloRunner | undefined;

export function installMonteCarloRunner(runner: MonteCarloRunner): void {
  installed = runner;
}

export function monteCarloRunner(): MonteCarloRunner {
  return installed ?? inThreadMonteCarloRunner(methodEngine());
}
