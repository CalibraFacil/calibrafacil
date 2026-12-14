import {
  INTEGRATION_STATUSES,
  INTEGRATION_SYNC_ITEM_STATUSES,
  INTEGRATION_SYNC_STATUSES,
} from "@calibra-facil/shared";
import { defineStateMachine } from "../state-machine";

export const INTEGRATION_MACHINE = defineStateMachine({
  name: "integration",
  states: INTEGRATION_STATUSES,
  commands: [
    "create",
    "reconnect",
    "recover",
    "require_action",
    "disable",
    "enable",
  ],
  transitions: [
    { from: null, command: "create", to: "ACTIVE" },
    { from: "ACTIVE", command: "reconnect", to: "ACTIVE" },
    { from: "DISABLED", command: "reconnect", to: "ACTIVE" },
    { from: "ACTION_REQUIRED", command: "reconnect", to: "ACTIVE" },
    { from: "ACTION_REQUIRED", command: "recover", to: "ACTIVE" },
    { from: "ACTIVE", command: "require_action", to: "ACTION_REQUIRED" },
    { from: "DISABLED", command: "require_action", to: "ACTION_REQUIRED" },
    {
      from: "ACTION_REQUIRED",
      command: "require_action",
      to: "ACTION_REQUIRED",
    },
    { from: "ACTIVE", command: "disable", to: "DISABLED" },
    { from: "ACTION_REQUIRED", command: "disable", to: "DISABLED" },
    { from: "DISABLED", command: "disable", to: "DISABLED" },
    { from: "DISABLED", command: "enable", to: "ACTIVE" },
  ],
});

export const INTEGRATION_SYNC_RUN_MACHINE = defineStateMachine({
  name: "integration sync run",
  states: INTEGRATION_SYNC_STATUSES,
  commands: ["create", "start", "finish", "fail"],
  transitions: [
    { from: null, command: "create", to: "PENDING" },
    { from: "PENDING", command: "start", to: "RUNNING" },
    { from: "RUNNING", command: "start", to: "RUNNING" },
    { from: "RUNNING", command: "finish", to: "COMPLETED" },
    { from: "RUNNING", command: "finish", to: "PARTIAL" },
    { from: "RUNNING", command: "finish", to: "FAILED" },
    { from: "PENDING", command: "fail", to: "FAILED" },
    { from: "RUNNING", command: "fail", to: "FAILED" },
  ],
});

export const INTEGRATION_SYNC_ITEM_MACHINE = defineStateMachine({
  name: "integration sync item",
  states: INTEGRATION_SYNC_ITEM_STATUSES,
  commands: ["create", "succeed", "fail"],
  transitions: [
    { from: null, command: "create", to: "RUNNING" },
    { from: "RUNNING", command: "succeed", to: "SUCCEEDED" },
    { from: "RUNNING", command: "fail", to: "FAILED" },
    { from: "RUNNING", command: "fail", to: "DEAD_LETTER" },
  ],
});
