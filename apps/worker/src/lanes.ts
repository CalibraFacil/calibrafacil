import { createPollLoop, type PollLoop } from "./poll-loop";
import type { QueueRuntimeConfig } from "./queue-runtime";

const LANES = ["short", "long"] as const;

export function createLanes(options: {
  config: QueueRuntimeConfig;
  process: (
    config: QueueRuntimeConfig,
    isStopping: () => boolean,
  ) => Promise<unknown>;
  onError: (error: unknown) => void;
}): Pick<PollLoop, "start" | "stop"> {
  const loops = LANES.map((lane) =>
    createPollLoop({
      intervalMs: options.config.pollIntervalMs,
      task: (isStopping) =>
        options.process({ ...options.config, lane }, isStopping),
      onError: options.onError,
    }),
  );
  return {
    start() {
      for (const loop of loops) loop.start();
    },
    async stop() {
      await Promise.all(loops.map((loop) => loop.stop()));
    },
  };
}
