import { SERVICE_ORDER_QUOTE_STATUSES } from "@calibra-facil/shared/service-orders";
import { defineStateMachine } from "../state-machine";

const SERVICE_ORDER_QUOTE_COMMANDS = [
  "create",
  "edit",
  "send",
  "approve",
  "reject",
] as const;

export const SERVICE_ORDER_QUOTE_MACHINE = defineStateMachine({
  name: "service order quote",
  states: SERVICE_ORDER_QUOTE_STATUSES,
  commands: SERVICE_ORDER_QUOTE_COMMANDS,
  transitions: [
    { from: null, command: "create", to: "draft" },
    { from: "draft", command: "edit", to: "draft" },
    { from: "draft", command: "send", to: "sent" },
    { from: "sent", command: "approve", to: "approved" },
    { from: "sent", command: "reject", to: "rejected" },
  ],
});

export function canEditServiceOrderQuote(status: string): boolean {
  return SERVICE_ORDER_QUOTE_MACHINE.canTransition(status, "edit");
}

export function canApproveServiceOrderQuote(status: string): boolean {
  return SERVICE_ORDER_QUOTE_MACHINE.canTransition(status, "approve");
}
