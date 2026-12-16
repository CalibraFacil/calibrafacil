import type { BackgroundJobMessage } from "@calibra-facil/schemas";

const DAY_MS = 24 * 3_600_000;

const INBOX_WINDOW_DAYS = 30;

const READ_AFTER_DAYS = 2;

export type InboxEvent =
  | { kind: "job-submitted"; jobId: number }
  | { kind: "job-rejected"; jobId: number }
  | { kind: "nc"; ncId: number }
  | { kind: "request"; requestId: number };

export type OpenWork = {
  inReview: ReadonlySet<number>;
  rejected: ReadonlySet<number>;
  organizationId: string;
};

function numberIn(payload: Record<string, unknown>, key: string) {
  const value = payload[key];
  return typeof value === "number" ? value : null;
}

export function inboxEvent(
  message: BackgroundJobMessage,
  work: OpenWork,
): InboxEvent | null {
  if (message.type !== "NOTIFICATION") return null;
  const { payload } = message;
  switch (message.notificationType) {
    case "JOB_SUBMITTED_FOR_REVIEW": {
      const jobId = numberIn(payload, "jobId");
      return jobId !== null && work.inReview.has(jobId)
        ? { kind: "job-submitted", jobId }
        : null;
    }
    case "JOB_REJECTED": {
      const jobId = numberIn(payload, "jobId");
      return jobId !== null && work.rejected.has(jobId)
        ? { kind: "job-rejected", jobId }
        : null;
    }
    case "NC_CREATED": {
      const ncId = numberIn(payload, "ncId");
      return ncId !== null && payload.organizationId === work.organizationId
        ? { kind: "nc", ncId }
        : null;
    }
    case "CALIBRATION_REQUEST_SUBMITTED": {
      const requestId = numberIn(payload, "requestId");
      return requestId !== null ? { kind: "request", requestId } : null;
    }
    default:
      return null;
  }
}

export function inboxState(
  occurredAt: Date,
  now: Date,
): { show: boolean; read: boolean } {
  const age = now.getTime() - occurredAt.getTime();
  return {
    show: age >= 0 && age <= INBOX_WINDOW_DAYS * DAY_MS,
    read: age > READ_AFTER_DAYS * DAY_MS,
  };
}
