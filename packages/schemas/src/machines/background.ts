import { defineStateMachine } from "../state-machine";

const APP_QUEUE_JOB_STATUSES = [
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
] as const;
export type AppQueueJobStatus = (typeof APP_QUEUE_JOB_STATUSES)[number];

export const APP_QUEUE_JOB_MACHINE = defineStateMachine({
  name: "queue job",
  states: APP_QUEUE_JOB_STATUSES,
  commands: [
    "create",
    "claim",
    "complete",
    "fail",
    "dead_letter",
    "reclaim_stale",
    "settle_inline",
  ],
  transitions: [
    { from: null, command: "create", to: "PENDING" },
    { from: "PENDING", command: "claim", to: "PROCESSING" },
    { from: "PROCESSING", command: "complete", to: "COMPLETED" },
    { from: "PROCESSING", command: "fail", to: "PENDING" },
    { from: "PROCESSING", command: "fail", to: "FAILED" },
    { from: "PROCESSING", command: "dead_letter", to: "FAILED" },
    { from: "PROCESSING", command: "reclaim_stale", to: "PENDING" },
    { from: "PROCESSING", command: "reclaim_stale", to: "FAILED" },
    { from: "PENDING", command: "settle_inline", to: "COMPLETED" },
  ],
});

const QUEUE_JOB_RECEIPT_STATUSES = ["RUNNING", "COMPLETED"] as const;
export type QueueJobReceiptStatus = (typeof QUEUE_JOB_RECEIPT_STATUSES)[number];

export const QUEUE_JOB_RECEIPT_MACHINE = defineStateMachine({
  name: "queue job receipt",
  states: QUEUE_JOB_RECEIPT_STATUSES,
  commands: ["claim", "complete"],
  transitions: [
    { from: null, command: "claim", to: "RUNNING" },
    { from: "RUNNING", command: "claim", to: "RUNNING" },
    { from: "RUNNING", command: "complete", to: "COMPLETED" },
  ],
});

const PORTAL_EXPORT_JOB_STATUSES = [
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
] as const;
export type PortalExportJobStatus = (typeof PORTAL_EXPORT_JOB_STATUSES)[number];

export const PORTAL_EXPORT_JOB_MACHINE = defineStateMachine({
  name: "portal export job",
  states: PORTAL_EXPORT_JOB_STATUSES,
  commands: ["create", "claim", "complete", "fail"],
  transitions: [
    { from: null, command: "create", to: "PENDING" },
    { from: "PENDING", command: "claim", to: "PROCESSING" },
    { from: "PROCESSING", command: "claim", to: "PROCESSING" },
    { from: "PROCESSING", command: "complete", to: "COMPLETED" },
    { from: "PENDING", command: "fail", to: "FAILED" },
    { from: "PROCESSING", command: "fail", to: "FAILED" },
  ],
});

const CRON_RUN_STATUSES = ["ok", "error"] as const;

export const CRON_RUN_MACHINE = defineStateMachine({
  name: "cron run",
  states: CRON_RUN_STATUSES,
  commands: ["record"],
  transitions: [
    { from: null, command: "record", to: "ok" },
    { from: null, command: "record", to: "error" },
    { from: "ok", command: "record", to: "error" },
    { from: "error", command: "record", to: "ok" },
  ],
});
