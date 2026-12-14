import type { JobStatus } from "./job-status";

export const JOB_COMMANDS = [
  "create",
  "execute",
  "submit",
  "reject",
  "approve",
  "complete_render",
  "fail_render",
  "retry_render",
  "revert_approval",
  "cancel",
  "amend",
  "edit",
  "assign",
] as const;

export type JobCommand = (typeof JOB_COMMANDS)[number];

export type JobTransition = {
  readonly from: JobStatus | null;
  readonly command: JobCommand;
  readonly to: JobStatus;
};

export const JOB_TRANSITIONS: readonly JobTransition[] = [
  { from: null, command: "create", to: "DRAFT" },

  { from: "DRAFT", command: "execute", to: "IN_PROGRESS" },
  { from: "IN_PROGRESS", command: "execute", to: "IN_PROGRESS" },
  { from: "REJECTED", command: "execute", to: "REJECTED" },

  { from: "DRAFT", command: "submit", to: "REVIEW" },
  { from: "IN_PROGRESS", command: "submit", to: "REVIEW" },
  { from: "REJECTED", command: "submit", to: "REVIEW" },

  { from: "REVIEW", command: "reject", to: "REJECTED" },
  { from: "RENDER_FAILED", command: "reject", to: "REJECTED" },

  { from: "REVIEW", command: "approve", to: "GENERATING_PDF" },

  { from: "GENERATING_PDF", command: "complete_render", to: "APPROVED" },
  { from: "SUPERSEDED", command: "complete_render", to: "SUPERSEDED" },

  { from: "GENERATING_PDF", command: "fail_render", to: "RENDER_FAILED" },
  { from: "RENDER_FAILED", command: "retry_render", to: "GENERATING_PDF" },

  { from: "GENERATING_PDF", command: "revert_approval", to: "REVIEW" },

  { from: "DRAFT", command: "cancel", to: "CANCELED" },
  { from: "IN_PROGRESS", command: "cancel", to: "CANCELED" },
  { from: "REVIEW", command: "cancel", to: "CANCELED" },
  { from: "REJECTED", command: "cancel", to: "CANCELED" },

  { from: "APPROVED", command: "amend", to: "SUPERSEDED" },

  { from: "DRAFT", command: "edit", to: "DRAFT" },
  { from: "IN_PROGRESS", command: "edit", to: "IN_PROGRESS" },
  { from: "REVIEW", command: "edit", to: "REVIEW" },
  { from: "REJECTED", command: "edit", to: "REJECTED" },
  { from: "GENERATING_PDF", command: "edit", to: "GENERATING_PDF" },

  { from: "DRAFT", command: "assign", to: "DRAFT" },
  { from: "IN_PROGRESS", command: "assign", to: "IN_PROGRESS" },
  { from: "REVIEW", command: "assign", to: "REVIEW" },
  { from: "REJECTED", command: "assign", to: "REJECTED" },
];

export function allowedFrom(command: JobCommand): JobStatus[] {
  const statuses: JobStatus[] = [];
  for (const transition of JOB_TRANSITIONS) {
    if (transition.command === command && transition.from !== null) {
      statuses.push(transition.from);
    }
  }
  return statuses;
}

export function targetOf(
  from: string | null,
  command: JobCommand,
): JobStatus | null {
  for (const transition of JOB_TRANSITIONS) {
    if (transition.command === command && transition.from === from) {
      return transition.to;
    }
  }
  return null;
}

export function canTransition(from: string | null, command: JobCommand) {
  return targetOf(from, command) !== null;
}

export function requireTargetOf(
  from: string | null,
  command: JobCommand,
): JobStatus {
  const target = targetOf(from, command);
  if (target === null) {
    throw new Error(
      `Illegal job transition: ${command} from ${from ?? "(no status)"}`,
    );
  }
  return target;
}
