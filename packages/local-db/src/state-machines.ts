import {
  defineStateMachine,
  type StateMachine,
} from "@calibra-facil/schemas/state-machine";
import { MARK_MACHINE } from "@calibra-facil/schemas/machines/marks";
import {
  ATTACHMENT_UPLOAD_STATUSES,
  OUTBOX_STATUSES,
  SYNC_CONFLICT_STATUSES,
} from "@calibra-facil/schemas/sync-status";

export const OUTBOX_MACHINE = defineStateMachine({
  name: "outbox event",
  states: OUTBOX_STATUSES,
  commands: [
    "create",
    "fail",
    "accept",
    "reject",
    "conflict",
    "requeue",
    "discard",
  ],
  transitions: [
    { from: null, command: "create", to: "pending" },
    { from: "pending", command: "fail", to: "failed" },
    { from: "failed", command: "fail", to: "failed" },
    { from: "pending", command: "accept", to: "synced" },
    { from: "failed", command: "accept", to: "synced" },
    { from: "pending", command: "reject", to: "dead" },
    { from: "failed", command: "reject", to: "dead" },
    { from: "pending", command: "conflict", to: "conflict" },
    { from: "failed", command: "conflict", to: "conflict" },
    { from: "dead", command: "requeue", to: "pending" },
    { from: "conflict", command: "requeue", to: "pending" },
    { from: "dead", command: "discard", to: "discarded" },
    { from: "pending", command: "discard", to: "discarded" },
    { from: "failed", command: "discard", to: "discarded" },
    { from: "conflict", command: "discard", to: "discarded" },
  ],
});

const SYNC_CONFLICT_MACHINE = defineStateMachine({
  name: "sync conflict",
  states: SYNC_CONFLICT_STATUSES,
  commands: ["create", "resolve", "discard"],
  transitions: [
    { from: null, command: "create", to: "open" },
    { from: "open", command: "resolve", to: "resolved" },
    { from: "open", command: "discard", to: "discarded_by_user" },
  ],
});

const ATTACHMENT_UPLOAD_MACHINE = defineStateMachine({
  name: "attachment upload",
  states: ATTACHMENT_UPLOAD_STATUSES,
  commands: ["create", "upload", "link", "retry", "kill"],
  transitions: [
    { from: null, command: "create", to: "pending" },
    { from: "pending", command: "upload", to: "uploaded" },
    { from: "uploaded", command: "upload", to: "uploaded" },
    { from: "uploaded", command: "link", to: "synced" },
    { from: "pending", command: "link", to: "synced" },
    { from: "uploaded", command: "retry", to: "pending" },
    { from: "dead", command: "retry", to: "pending" },
    { from: "pending", command: "kill", to: "dead" },
    { from: "uploaded", command: "kill", to: "dead" },
  ],
});

type GuardedLocalColumn = {
  table: string;
  column: string;
  machine: Pick<
    StateMachine<string, string>,
    "name" | "creationStates" | "statePairs"
  >;
  history?: readonly string[];
};

const LOCAL_GUARDED_COLUMNS: readonly GuardedLocalColumn[] = [
  { table: "outbox", column: "status", machine: OUTBOX_MACHINE },
  {
    table: "sync_conflicts",
    column: "status",
    machine: SYNC_CONFLICT_MACHINE,
    history: ["ignored"],
  },
  {
    table: "attachments",
    column: "upload_status",
    machine: ATTACHMENT_UPLOAD_MACHINE,
  },
];

function literal(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function sqliteStatusGuardSql(guarded: GuardedLocalColumn): string {
  const { table, column, machine } = guarded;
  const created = machine.creationStates().map(literal).join(", ");
  const pairs = machine
    .statePairs()
    .map(([from, to]) => literal(`${from}>${to}`))
    .join(", ");
  return `DROP TRIGGER IF EXISTS ${table}_${column}_insert_guard;
CREATE TRIGGER ${table}_${column}_insert_guard
BEFORE INSERT ON ${table}
WHEN NEW.${column} NOT IN (${created})
BEGIN
  SELECT RAISE(ABORT, 'illegal ${machine.name} creation ${column}');
END;
DROP TRIGGER IF EXISTS ${table}_${column}_transition_guard;
CREATE TRIGGER ${table}_${column}_transition_guard
BEFORE UPDATE OF ${column} ON ${table}
WHEN NEW.${column} IS NOT OLD.${column}
  AND (OLD.${column} || '>' || NEW.${column}) NOT IN (${pairs})
BEGIN
  SELECT RAISE(ABORT, 'illegal ${machine.name} transition');
END;`;
}

export function sqliteStatusGuardsSql(): string {
  return LOCAL_GUARDED_COLUMNS.map(sqliteStatusGuardSql).join("\n");
}

const HELD_MARK_COLUMN: GuardedLocalColumn = {
  table: "held_marks",
  column: "status",
  machine: {
    name: MARK_MACHINE.name,
    creationStates: () => ["with_technician"],
    statePairs: () => MARK_MACHINE.statePairs(),
  },
};

export function sqliteMarkGuardsSql(): string {
  return sqliteStatusGuardSql(HELD_MARK_COLUMN);
}
