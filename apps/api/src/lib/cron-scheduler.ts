import { Cron } from "croner";
import { log } from "./logger";
import { reportServerError } from "./observability";

export type CronEntry = { path: string; schedule: string };

export type InFlightRuns = {
  track: <T>(run: Promise<T>) => Promise<T>;
  idle: () => Promise<void>;
};

export function createInFlightRuns(): InFlightRuns {
  const running = new Set<Promise<unknown>>();
  return {
    track(run) {
      running.add(run);
      const forget = () => {
        running.delete(run);
      };
      run.then(forget, forget);
      return run;
    },
    async idle() {
      while (running.size > 0) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        await Promise.allSettled(running);
      }
    },
  };
}

export function startCronScheduler(options: {
  entries: readonly CronEntry[];
  dispatch: (request: Request) => Promise<Response>;
  secret: string | undefined;
  inFlight?: InFlightRuns;
}): Cron[] {
  const run = async (entry: CronEntry) => {
    const startedAt = Date.now();
    try {
      const response = await options.dispatch(
        new Request(`http://localhost${entry.path}`, {
          headers: options.secret
            ? { authorization: `Bearer ${options.secret}` }
            : {},
        }),
      );
      const outcome = `${response.status} in ${Date.now() - startedAt} ms`;
      if (response.ok) console.info(`[cron] ${entry.path}: ${outcome}`);
      else log("error", "cron_task_failed", { path: entry.path, outcome });
    } catch (error) {
      reportServerError(error, {
        surface: "cron-scheduler",
        tags: { path: entry.path },
      });
    }
  };

  return options.entries.map(
    (entry) =>
      new Cron(
        entry.schedule,
        { name: entry.path, timezone: "Etc/UTC", protect: true },
        () => {
          const started = run(entry);
          return options.inFlight ? options.inFlight.track(started) : started;
        },
      ),
  );
}
