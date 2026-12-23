import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createLanes } from "./lanes";
import type { QueueRuntimeConfig } from "./queue-runtime";

const CONFIG: QueueRuntimeConfig = {
  workerId: "worker",
  batchSize: 10,
  pollIntervalMs: 2_000,
  staleAfterMs: 600_000,
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the worker's two lanes", () => {
  it("keeps polling for certificates every interval while a validation runs for five minutes", async () => {
    const polls: number[] = [];
    let validations = 0;
    const lanes = createLanes({
      config: CONFIG,
      process: async (config) => {
        if (config.lane === "long") {
          validations += 1;
          await new Promise((resolve) => setTimeout(resolve, 300_000));
          return;
        }
        polls.push(Date.now());
      },
      onError: vi.fn(),
    });
    lanes.start();
    await vi.advanceTimersByTimeAsync(299_000);
    expect(validations).toBe(1);
    const waits = polls.slice(1).map((at, index) => at - (polls[index] ?? 0));
    expect(polls.length).toBeGreaterThan(140);
    expect(Math.max(...waits)).toBe(2_000);
    const stopped = lanes.stop();
    await vi.advanceTimersByTimeAsync(1_000);
    await stopped;
  });

  it("stops both, waiting for what each has in progress", async () => {
    const finished: string[] = [];
    const lanes = createLanes({
      config: CONFIG,
      process: async (config) => {
        await new Promise((resolve) => setTimeout(resolve, 3_000));
        finished.push(config.lane ?? "");
      },
      onError: vi.fn(),
    });
    lanes.start();
    const stopped = lanes.stop();
    await vi.advanceTimersByTimeAsync(3_000);
    await stopped;
    await vi.advanceTimersByTimeAsync(10_000);
    expect([...finished].sort()).toEqual(["long", "short"]);
  });
});
