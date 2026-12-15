import type { CronEntry } from "../lib/cron-scheduler";

export const CRON_SCHEDULE = {
  integrations: { schedule: "*/30 * * * *", leaseSeconds: 120 },
  "scheduled-emails": { schedule: "0 * * * *", leaseSeconds: 3000 },
  "auth-maintenance": { schedule: "30 4 * * 1", leaseSeconds: 120 },
  "service-order-emails": { schedule: "*/30 * * * *", leaseSeconds: 120 },
  "oot-emails": { schedule: "*/30 * * * *", leaseSeconds: 120 },
  "queue-backstop": { schedule: "*/30 * * * *", leaseSeconds: 120 },
  "spc-recompute": { schedule: "0 3 * * *", leaseSeconds: 120 },
  "email-domain-health": { schedule: "30 3 * * *", leaseSeconds: 120 },
  "portal-domain-reverify": { schedule: "15 3 * * *", leaseSeconds: 300 },
  "certificate-drift": { schedule: "0 6 * * *", leaseSeconds: 300 },
  "records-purge": { schedule: "0 5 * * 0", leaseSeconds: 300 },
  "sync-change-log-purge": { schedule: "15 4 * * *", leaseSeconds: 300 },
  "approval-effects-reconcile": { schedule: "45 3 * * *", leaseSeconds: 600 },
  "automatic-send": { schedule: "*/5 * * * *", leaseSeconds: 120 },
  "audit-chain-verify": { schedule: "45 4 * * *", leaseSeconds: 900 },
  "instrument-catalog-sync": { schedule: "0 2 * * 1", leaseSeconds: 120 },
  "retention-sweep": { schedule: "30 5 * * 0", leaseSeconds: 120 },
  "einvoice-delivery": { schedule: "*/10 * * * *", leaseSeconds: 540 },
} as const satisfies Record<string, { schedule: string; leaseSeconds: number }>;

export type CronJobName = keyof typeof CRON_SCHEDULE;

export function isCronJobName(value: string): value is CronJobName {
  return Object.hasOwn(CRON_SCHEDULE, value);
}

const DEPRECATED_CRON_ALIASES = {
  notifications: "scheduled-emails",
  "portal-digest": "scheduled-emails",
} as const satisfies Record<string, CronJobName>;

function isDeprecatedCronAlias(
  value: string,
): value is keyof typeof DEPRECATED_CRON_ALIASES {
  return Object.hasOwn(DEPRECATED_CRON_ALIASES, value);
}

export function cronAliasTarget(value: string): CronJobName | null {
  return isDeprecatedCronAlias(value) ? DEPRECATED_CRON_ALIASES[value] : null;
}

export const CRON_ENTRIES: readonly CronEntry[] = Object.entries(
  CRON_SCHEDULE,
).map(([name, { schedule }]) => ({ path: `/api/cron/${name}`, schedule }));
