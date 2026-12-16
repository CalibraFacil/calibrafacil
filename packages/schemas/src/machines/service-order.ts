import {
  SERVICE_ORDER_STATUSES,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import type { MarkEntryAction } from "@calibra-facil/shared/marks";
import { defineStateMachine, type Transition } from "../state-machine";

const SERVICE_ORDER_COMMANDS = [
  "create",
  "set_status",
  "evaluate",
  "start_repair",
  "finish_repair",
  "send_quote",
  "approve_quote",
  "reject_quote",
  "deliver",
  "close",
  "cancel",
  "reopen",
] as const;
export type ServiceOrderCommand = (typeof SERVICE_ORDER_COMMANDS)[number];

type Row = Transition<ServiceOrderStatus, ServiceOrderCommand>;

const STATUS_GRAPH: Record<ServiceOrderStatus, ServiceOrderStatus[]> = {
  opened: ["awaiting_tech_evaluation", "canceled"],
  awaiting_tech_evaluation: ["under_evaluation", "canceled"],
  under_evaluation: [
    "awaiting_quote_approval",
    "awaiting_calibration",
    "awaiting_final_review",
    "ready_for_pickup",
    "canceled",
  ],
  awaiting_quote_approval: ["quote_approved", "quote_rejected", "canceled"],
  quote_approved: ["repair_in_progress", "awaiting_calibration"],
  quote_rejected: ["ready_for_pickup", "canceled"],
  repair_in_progress: ["awaiting_calibration", "awaiting_final_review"],
  awaiting_calibration: ["calibration_in_progress", "awaiting_final_review"],
  calibration_in_progress: ["awaiting_final_review"],
  awaiting_final_review: ["ready_for_pickup"],
  ready_for_pickup: ["delivered"],
  delivered: ["closed"],
  closed: [],
  canceled: [],
  warranty_return: ["awaiting_tech_evaluation", "under_evaluation", "canceled"],
};

const SERVICE_ORDER_EVALUABLE_STATUSES = [
  "opened",
  "awaiting_tech_evaluation",
  "under_evaluation",
  "warranty_return",
] as const satisfies readonly ServiceOrderStatus[];

const SERVICE_ORDER_EVALUATION_OUTCOMES = [
  "awaiting_quote_approval",
  "awaiting_calibration",
  "ready_for_pickup",
] as const satisfies readonly ServiceOrderStatus[];

const SERVICE_ORDER_WORK_IN_PROGRESS_STATUSES = [
  "repair_in_progress",
  "awaiting_calibration",
  "calibration_in_progress",
  "awaiting_final_review",
] as const satisfies readonly ServiceOrderStatus[];

const FINAL: readonly ServiceOrderStatus[] = ["closed", "canceled"];

function rows(): Row[] {
  const table: Row[] = [
    { from: null, command: "create", to: "opened" },
    { from: null, command: "create", to: "awaiting_tech_evaluation" },
    { from: null, command: "create", to: "warranty_return" },
  ];

  for (const from of SERVICE_ORDER_STATUSES) {
    for (const to of STATUS_GRAPH[from]) {
      table.push({ from, command: "set_status", to });
    }
  }

  for (const from of SERVICE_ORDER_EVALUABLE_STATUSES) {
    for (const to of SERVICE_ORDER_EVALUATION_OUTCOMES) {
      table.push({ from, command: "evaluate", to });
    }
  }

  table.push(
    {
      from: "quote_approved",
      command: "start_repair",
      to: "repair_in_progress",
    },
    {
      from: "repair_in_progress",
      command: "start_repair",
      to: "repair_in_progress",
    },
    {
      from: "repair_in_progress",
      command: "finish_repair",
      to: "awaiting_calibration",
    },
    {
      from: "repair_in_progress",
      command: "finish_repair",
      to: "awaiting_final_review",
    },
    {
      from: "awaiting_calibration",
      command: "finish_repair",
      to: "awaiting_calibration",
    },
    {
      from: "awaiting_calibration",
      command: "finish_repair",
      to: "awaiting_final_review",
    },
    {
      from: "calibration_in_progress",
      command: "finish_repair",
      to: "awaiting_final_review",
    },
    {
      from: "awaiting_final_review",
      command: "finish_repair",
      to: "awaiting_final_review",
    },
  );

  for (const from of SERVICE_ORDER_STATUSES) {
    if (FINAL.includes(from)) continue;
    const onBench = SERVICE_ORDER_WORK_IN_PROGRESS_STATUSES.some(
      (status) => status === from,
    );
    table.push({
      from,
      command: "send_quote",
      to: onBench ? from : "awaiting_quote_approval",
    });
  }

  table.push(
    {
      from: "awaiting_quote_approval",
      command: "approve_quote",
      to: "quote_approved",
    },
    {
      from: "awaiting_quote_approval",
      command: "reject_quote",
      to: "quote_rejected",
    },
    { from: "ready_for_pickup", command: "deliver", to: "delivered" },
    { from: "delivered", command: "close", to: "closed" },
  );

  for (const from of SERVICE_ORDER_STATUSES) {
    if (STATUS_GRAPH[from].includes("canceled")) {
      table.push({ from, command: "cancel", to: "canceled" });
    }
  }

  table.push(
    { from: "closed", command: "reopen", to: "delivered" },
    { from: "closed", command: "reopen", to: "awaiting_tech_evaluation" },
  );
  for (const from of SERVICE_ORDER_STATUSES) {
    if (STATUS_GRAPH[from].includes("canceled")) {
      table.push({ from: "canceled", command: "reopen", to: from });
    }
  }
  if (!STATUS_GRAPH.awaiting_tech_evaluation.includes("canceled")) {
    table.push({
      from: "canceled",
      command: "reopen",
      to: "awaiting_tech_evaluation",
    });
  }

  return table;
}

export const SERVICE_ORDER_MACHINE = defineStateMachine({
  name: "service order",
  states: SERVICE_ORDER_STATUSES,
  commands: SERVICE_ORDER_COMMANDS,
  transitions: rows(),
});

export function canSetServiceOrderStatus(
  from: ServiceOrderStatus,
  to: ServiceOrderStatus,
): boolean {
  return SERVICE_ORDER_MACHINE.canTransition(from, "set_status", to);
}

export function isServiceOrderDecidingQuoteStatus(
  status: ServiceOrderStatus,
): boolean {
  return SERVICE_ORDER_MACHINE.canTransition(status, "approve_quote");
}

export function isServiceOrderWorkInProgressStatus(
  status: ServiceOrderStatus,
): boolean {
  return SERVICE_ORDER_WORK_IN_PROGRESS_STATUSES.some((s) => s === status);
}

const REMOVE_ONLY: readonly MarkEntryAction[] = ["removed"];
const REMOVE_AND_APPLY: readonly MarkEntryAction[] = ["removed", "applied"];

const MARK_ACTIONS_BY_STATUS: Record<
  ServiceOrderStatus,
  readonly MarkEntryAction[]
> = {
  opened: [],
  awaiting_tech_evaluation: [],
  warranty_return: [],
  under_evaluation: REMOVE_ONLY,
  awaiting_quote_approval: REMOVE_ONLY,
  quote_approved: REMOVE_ONLY,
  quote_rejected: REMOVE_AND_APPLY,
  repair_in_progress: REMOVE_AND_APPLY,
  awaiting_calibration: REMOVE_AND_APPLY,
  calibration_in_progress: REMOVE_AND_APPLY,
  awaiting_final_review: REMOVE_AND_APPLY,
  ready_for_pickup: REMOVE_AND_APPLY,
  delivered: REMOVE_AND_APPLY,
  closed: [],
  canceled: [],
};

export function serviceOrderMarkActions(
  status: ServiceOrderStatus,
): readonly MarkEntryAction[] {
  return MARK_ACTIONS_BY_STATUS[status];
}
