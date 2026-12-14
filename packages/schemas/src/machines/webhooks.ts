import {
  PUBLIC_API_WEBHOOK_DELIVERY_STATUSES,
  PUBLIC_API_WEBHOOK_SUBSCRIPTION_STATUSES,
} from "@calibra-facil/shared";
import { defineStateMachine } from "../state-machine";

export const WEBHOOK_SUBSCRIPTION_MACHINE = defineStateMachine({
  name: "webhook subscription",
  states: PUBLIC_API_WEBHOOK_SUBSCRIPTION_STATUSES,
  commands: ["create", "set_status", "auto_disable"],
  transitions: [
    { from: null, command: "create", to: "ACTIVE" },
    { from: null, command: "create", to: "INACTIVE" },
    { from: "ACTIVE", command: "set_status", to: "INACTIVE" },
    { from: "INACTIVE", command: "set_status", to: "ACTIVE" },
    { from: "ACTIVE", command: "auto_disable", to: "INACTIVE" },
  ],
});

export const WEBHOOK_DELIVERY_MACHINE = defineStateMachine({
  name: "webhook delivery",
  states: PUBLIC_API_WEBHOOK_DELIVERY_STATUSES,
  commands: ["create", "retry", "succeed", "fail"],
  transitions: [
    { from: null, command: "create", to: "PENDING" },
    { from: "PENDING", command: "retry", to: "PENDING" },
    { from: "PENDING", command: "succeed", to: "SUCCESS" },
    { from: "PENDING", command: "fail", to: "FAILED" },
  ],
});
