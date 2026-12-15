import {
  MARK_ACCOUNTABILITY_STATUSES,
  MARK_NOTICE_STATUSES,
  MARK_STATUSES,
} from "@calibra-facil/shared/marks";
import { defineStateMachine } from "../state-machine";

const IN_HAND = ["available", "with_technician"] as const;
const CLOSED = ["spoiled", "lost", "stolen", "returned", "cancelled"] as const;

export const MARK_MACHINE = defineStateMachine({
  name: "mark",
  states: MARK_STATUSES,
  commands: [
    "receive",
    "distribute",
    "collect",
    "apply",
    "revert_application",
    "remove",
    "find_broken",
    "spoil",
    "lose",
    "report_stolen",
    "return_to_authority",
    "cancel",
    "reinstate",
  ],
  transitions: [
    { from: null, command: "receive", to: "available" },
    { from: "available", command: "distribute", to: "with_technician" },
    { from: "with_technician", command: "collect", to: "available" },
    { from: "with_technician", command: "apply", to: "applied" },
    {
      from: "applied",
      command: "revert_application",
      to: "with_technician",
    },
    { from: "applied", command: "remove", to: "removed" },
    { from: "applied", command: "find_broken", to: "found_broken" },
    ...IN_HAND.flatMap((from) => [
      { from, command: "spoil" as const, to: "spoiled" as const },
      { from, command: "lose" as const, to: "lost" as const },
      { from, command: "report_stolen" as const, to: "stolen" as const },
      {
        from,
        command: "return_to_authority" as const,
        to: "returned" as const,
      },
      { from, command: "cancel" as const, to: "cancelled" as const },
    ]),
    ...CLOSED.map((from) => ({
      from,
      command: "reinstate" as const,
      to: "available" as const,
    })),
  ],
});

export type MarkCommand = (typeof MARK_MACHINE.commands)[number];

export const MARK_CLOSE_COMMANDS = [
  "spoil",
  "lose",
  "report_stolen",
  "return_to_authority",
  "cancel",
] as const satisfies readonly MarkCommand[];
export type MarkCloseCommand = (typeof MARK_CLOSE_COMMANDS)[number];

export const MARK_ACCOUNTABILITY_MACHINE = defineStateMachine({
  name: "mark accountability",
  states: MARK_ACCOUNTABILITY_STATUSES,
  commands: ["open", "mark_reported", "waive", "reopen"],
  transitions: [
    { from: null, command: "open", to: "pending" },
    { from: null, command: "waive", to: "not_required" },
    { from: "pending", command: "mark_reported", to: "reported" },
    { from: "pending", command: "waive", to: "not_required" },
    { from: "reported", command: "reopen", to: "pending" },
    { from: "not_required", command: "reopen", to: "pending" },
  ],
});

export const MARK_NOTICE_MACHINE = defineStateMachine({
  name: "mark notice",
  states: MARK_NOTICE_STATUSES,
  commands: ["open", "mark_communicated", "dismiss", "reopen"],
  transitions: [
    { from: null, command: "open", to: "pending" },
    { from: "pending", command: "mark_communicated", to: "communicated" },
    { from: "pending", command: "dismiss", to: "dismissed" },
    { from: "communicated", command: "reopen", to: "pending" },
    { from: "dismissed", command: "reopen", to: "pending" },
  ],
});
