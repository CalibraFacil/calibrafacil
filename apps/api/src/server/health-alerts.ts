import { Cron } from "croner";
import { db } from "@calibra-facil/db";
import { cronRun } from "@calibra-facil/db/schema";
import { countQueueJobsByStatus } from "@calibra-facil/db/queue";
import type { CronEntry } from "../lib/cron-scheduler";
import { CRON_ENTRIES } from "../cron/schedule";

export type HealthAlerts = {
  ok: boolean;
  staleCrons: string[];
  failingCrons: string[];
  deadLetters: number;
};

export type CronState = {
  job: string;
  lastSuccessAt: Date | null;
  lastRunAt: Date | null;
  consecutiveFailures: number;
};

const MARGIN_MS = 10 * 60 * 1000;
const FAILURE_STREAK = 3;

export function intervalOf(schedule: string, now: Date): number {
  const [first, second] = new Cron(schedule, {
    paused: true,
    timezone: "UTC",
  }).nextRuns(2, now);
  if (!first || !second) return 24 * 60 * 60 * 1000;
  return second.getTime() - first.getTime();
}

export function judgeCrons(
  states: readonly CronState[],
  entries: readonly CronEntry[],
  now: Date,
): { stale: string[]; failing: string[] } {
  const byJob = new Map(states.map((state) => [state.job, state]));
  const stale: string[] = [];
  const failing: string[] = [];
  for (const entry of entries) {
    const job = entry.path.replace("/api/cron/", "");
    const state = byJob.get(job);
    if (!state?.lastRunAt) continue;
    if (state.consecutiveFailures >= FAILURE_STREAK) failing.push(job);
    const limit = 2 * intervalOf(entry.schedule, now) + MARGIN_MS;
    const since = state.lastSuccessAt ?? state.lastRunAt;
    if (now.getTime() - since.getTime() > limit) stale.push(job);
  }
  return { stale, failing };
}

export async function readHealthAlerts(
  now: Date = new Date(),
): Promise<HealthAlerts> {
  const [states, depth] = await Promise.all([
    db
      .select({
        job: cronRun.job,
        lastSuccessAt: cronRun.lastSuccessAt,
        lastRunAt: cronRun.lastRunAt,
        consecutiveFailures: cronRun.consecutiveFailures,
      })
      .from(cronRun),
    countQueueJobsByStatus(),
  ]);
  const { stale, failing } = judgeCrons(states, CRON_ENTRIES, now);
  return {
    ok: stale.length === 0 && failing.length === 0 && depth.failed === 0,
    staleCrons: stale,
    failingCrons: failing,
    deadLetters: depth.failed,
  };
}

export async function readCronSuccesses() {
  return db
    .select({ job: cronRun.job, lastSuccessAt: cronRun.lastSuccessAt })
    .from(cronRun);
}
