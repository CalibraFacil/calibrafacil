import type {
  SyncSchedulerState as SyncSchedulerWireState,
  SyncStatusSnapshot,
  SyncTrigger,
} from "@calibra-facil/contracts";

import type { LocalSyncRuntime } from "./sync";

export type SyncSchedulerState = {
  running: boolean;
  paused: boolean;
  syncing: boolean;
  consecutiveFailures: number;
  lastTrigger: SyncTrigger | null;
  lastRunStartedAt: string | null;
  lastError: string | null;
  nextRunAt: number | null;
};

export type LocalSyncSchedulerOptions = {
  mutationDebounceMs?: number;
  pollIntervalMs?: number;
  drainIntervalMs?: number;
  backoffBaseMs?: number;
  backoffMaxMs?: number;
  backoffJitter?: number;
  random?: () => number;
};

export type LocalSyncScheduler = {
  start(trigger?: SyncTrigger): void;
  stop(): void;
  pause(): void;
  resume(): void;
  request(trigger: SyncTrigger): Promise<SyncStatusSnapshot>;
  getState(): SyncSchedulerState;
};

const DEFAULTS = {
  mutationDebounceMs: 1_500,
  pollIntervalMs: 120_000,
  drainIntervalMs: 2_000,
  backoffBaseMs: 5_000,
  backoffMaxMs: 300_000,
  backoffJitter: 0.2,
} as const;

export function createLocalSyncScheduler(
  runtime: LocalSyncRuntime,
  options: LocalSyncSchedulerOptions = {},
): LocalSyncScheduler {
  const mutationDebounceMs =
    options.mutationDebounceMs ?? DEFAULTS.mutationDebounceMs;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULTS.pollIntervalMs;
  const drainIntervalMs = options.drainIntervalMs ?? DEFAULTS.drainIntervalMs;
  const backoffBaseMs = options.backoffBaseMs ?? DEFAULTS.backoffBaseMs;
  const backoffMaxMs = options.backoffMaxMs ?? DEFAULTS.backoffMaxMs;
  const backoffJitter = options.backoffJitter ?? DEFAULTS.backoffJitter;
  const random = options.random ?? Math.random;

  let running = false;
  let paused = false;
  let syncing = false;
  let consecutiveFailures = 0;
  let lastTrigger: SyncTrigger | null = null;
  let lastRunStartedAt: string | null = null;
  let lastError: string | null = null;
  let nextRunAt: number | null = null;
  let lastSnapshot: SyncStatusSnapshot | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingRerun = false;

  let waiters: Array<{
    resolve(snapshot: SyncStatusSnapshot): void;
    reject(error: unknown): void;
  }> = [];

  return {
    start(trigger = "startup") {
      if (running) return;
      running = true;
      paused = false;
      schedule(0, trigger);
    },
    stop() {
      running = false;
      clearTimer();
      nextRunAt = null;
      settleWaiters(new Error("Sincronização contínua foi encerrada."));
    },
    pause() {
      paused = true;
      clearTimer();
      nextRunAt = null;
      settleWaiters(new Error("Sincronização contínua está pausada."));
    },
    resume() {
      if (!paused) return;
      paused = false;
      if (!running) return;
      schedule(0, "manual");
    },
    request(trigger) {
      return new Promise<SyncStatusSnapshot>((resolve, reject) => {
        if (!running || paused) {
          reject(
            new Error(
              paused
                ? "Sincronização contínua está pausada."
                : "Sincronização contínua não está ativa.",
            ),
          );
          return;
        }

        waiters.push({ resolve, reject });
        schedule(delayForTrigger(trigger), trigger);
      });
    },
    getState() {
      return {
        running,
        paused,
        syncing,
        consecutiveFailures,
        lastTrigger,
        lastRunStartedAt,
        lastError,
        nextRunAt,
      };
    },
  };

  function delayForTrigger(trigger: SyncTrigger) {
    return trigger === "local-mutation" ? mutationDebounceMs : 0;
  }

  function schedule(delayMs: number, trigger: SyncTrigger) {
    if (!running || paused) return;

    lastTrigger = trigger;

    if (syncing) {
      pendingRerun = true;
      return;
    }

    if (
      trigger === "local-mutation" &&
      consecutiveFailures > 0 &&
      timer !== null
    ) {
      return;
    }

    const targetAt = Date.now() + Math.max(0, delayMs);
    if (timer !== null && nextRunAt !== null && nextRunAt <= targetAt) {
      return;
    }

    clearTimer();
    nextRunAt = targetAt;
    timer = setTimeoutUnref(
      () => {
        timer = null;
        nextRunAt = null;
        void runOnce();
      },
      Math.max(0, delayMs),
    );
  }

  async function runOnce() {
    if (!running || paused || syncing) return;

    syncing = true;
    pendingRerun = false;
    lastRunStartedAt = new Date().toISOString();
    const claimed = waiters;
    waiters = [];

    try {
      const snapshot = await runtime.runPushSync({
        includeDeferred: isDeliberateTrigger(lastTrigger),
      });

      if (snapshot.state === "error") {
        consecutiveFailures += 1;
        lastError = snapshot.lastError ?? "Sync completed with rejections";
      } else {
        consecutiveFailures = 0;
        lastError = null;
      }

      lastSnapshot = snapshot;
      for (const waiter of claimed) waiter.resolve(snapshot);
    } catch (error) {
      consecutiveFailures += 1;
      lastError = error instanceof Error ? error.message : "Sync failed";
      lastSnapshot = null;
      for (const waiter of claimed) waiter.reject(error);
    } finally {
      syncing = false;
      scheduleNextAfterRun();
    }
  }

  function scheduleNextAfterRun() {
    if (!running || paused) return;

    if (pendingRerun || waiters.length > 0) {
      pendingRerun = false;
      schedule(0, lastTrigger ?? "manual");
      return;
    }

    if (consecutiveFailures > 0) {
      schedule(backoffDelay(), "poll");
      return;
    }

    if (
      (lastSnapshot?.pendingOutboxCount ?? 0) -
        (lastSnapshot?.pendingForOtherUserCount ?? 0) -
        (lastSnapshot?.deferredOutboxCount ?? 0) -
        (lastSnapshot?.blockedOutboxCount ?? 0) >
      0
    ) {
      schedule(drainIntervalMs, "poll");
      return;
    }

    schedule(pollIntervalMs, "poll");
  }

  function isDeliberateTrigger(trigger: SyncTrigger | null) {
    return (
      trigger === "manual" || trigger === "reconnect" || trigger === "startup"
    );
  }

  function backoffDelay() {
    const exponential = Math.min(
      backoffMaxMs,
      backoffBaseMs * 2 ** (consecutiveFailures - 1),
    );
    return Math.round(exponential * (1 - backoffJitter * random()));
  }

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function settleWaiters(error: Error) {
    const claimed = waiters;
    waiters = [];
    for (const waiter of claimed) waiter.reject(error);
  }
}

function setTimeoutUnref(callback: () => void, delayMs: number) {
  const handle = setTimeout(callback, delayMs);

  if (
    typeof handle === "object" &&
    handle !== null &&
    "unref" in handle &&
    typeof handle.unref === "function"
  ) {
    handle.unref();
  }

  return handle;
}

export function toSyncSchedulerWireState(
  state: SyncSchedulerState,
): SyncSchedulerWireState {
  return {
    running: state.running,
    paused: state.paused,
    syncing: state.syncing,
    consecutiveFailures: state.consecutiveFailures,
    lastTrigger: state.lastTrigger,
    nextRunAt:
      state.nextRunAt === null ? null : new Date(state.nextRunAt).toISOString(),
  };
}
