export type PollLoop = {
  start: () => void;
  stop: () => Promise<void>;
  isStopping: () => boolean;
};

export function createPollLoop(options: {
  intervalMs: number;
  task: (isStopping: () => boolean) => Promise<unknown>;
  onError: (error: unknown) => void;
}): PollLoop {
  let stopping = false;
  let started = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let current: Promise<void> = Promise.resolve();

  const isStopping = () => stopping;

  const tick = async () => {
    timer = undefined;
    try {
      await options.task(isStopping);
    } catch (error) {
      options.onError(error);
    }
    if (!stopping) timer = setTimeout(run, options.intervalMs);
  };

  const run = () => {
    current = tick();
  };

  return {
    start() {
      if (started || stopping) return;
      started = true;
      run();
    },
    async stop() {
      stopping = true;
      clearTimeout(timer);
      timer = undefined;
      await current;
    },
    isStopping,
  };
}
