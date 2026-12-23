import { loadMathEngine } from "@calibra-facil/math-engine";
import type { MonteCarloRequest } from "@calibra-facil/method-definition";
import { describe, expect, it } from "vitest";

import { threadSimulator } from "./monte-carlo-simulator";

const LONG_REQUEST: MonteCarloRequest = {
  op: "model.evaluate",
  input: {
    formula: "a + b + c",
    quantities: Object.fromEntries(
      ["a", "b", "c"].map((symbol) => [
        symbol,
        {
          estimate: "1",
          uncertainty: { kind: "rectangular", halfWidth: "0.1" },
        },
      ]),
    ),
    coverageProbability: "0.95",
    degreesOfFreedomRule: "truncated",
  },
  options: { monteCarlo: { kind: "adaptive", significantDigits: 4 } },
};

describe("a Monte Carlo run on its own thread", () => {
  it("answers what the engine answers, and leaves the process free while it runs", async () => {
    const engine = await loadMathEngine();
    const simulator = threadSimulator(engine);
    let last = performance.now();
    let longestWait = 0;
    let turns = 0;
    const timer = setInterval(() => {
      const now = performance.now();
      longestWait = Math.max(longestWait, now - last);
      last = now;
      turns += 1;
    }, 5);
    const started = performance.now();
    const outcome = await simulator.run(LONG_REQUEST);
    const took = performance.now() - started;
    clearInterval(timer);
    simulator.close();
    expect(turns).toBeGreaterThan(10);
    expect(longestWait).toBeLessThan(took / 2);
    const [alone] = engine.batch([LONG_REQUEST]);
    if (!outcome?.ok || !alone.ok) throw new Error("a run was refused");
    expect(outcome.result).toEqual(alone.result);
    expect(outcome.result.monteCarlo?.trials).toBe("6750000");
  }, 60_000);

  it("rejects the run in flight when it is closed, so an abandoned job fails and is retried", async () => {
    const simulator = threadSimulator(await loadMathEngine());
    const run = simulator.run(LONG_REQUEST);
    simulator.close();
    await expect(run).rejects.toThrow("terminated");
  });
});
