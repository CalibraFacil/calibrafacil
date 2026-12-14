import type { LocalDatabasePartition } from "@calibra-facil/contracts";

function isSamePartition(
  a: LocalDatabasePartition | null,
  b: LocalDatabasePartition | null,
) {
  if (!a || !b) return false;

  return a.userId === b.userId && a.organizationId === b.organizationId;
}

export type LocalPartitionActivation =
  | { action: "reuse"; partition: LocalDatabasePartition }
  | { action: "start"; partition: LocalDatabasePartition; offline: boolean }
  | {
      action: "switch";
      from: LocalDatabasePartition;
      to: LocalDatabasePartition;
    }
  | { action: "refuse"; reason: LocalPartitionRefusal }
  | { action: "idle" };

export type LocalPartitionRefusal =
  | "offline-switch-requires-authentication"
  | "no-authorized-identity";

export type ResolveLocalPartitionInput = {
  requested: LocalDatabasePartition | null;
  identityVerified: boolean;
  running: LocalDatabasePartition | null;
  remembered: LocalDatabasePartition | null;
};

export function resolveLocalPartitionActivation({
  requested,
  identityVerified,
  running,
  remembered,
}: ResolveLocalPartitionInput): LocalPartitionActivation {
  if (!requested) {
    if (running) return { action: "reuse", partition: running };
    if (remembered) {
      return { action: "start", partition: remembered, offline: true };
    }

    return { action: "idle" };
  }

  if (isSamePartition(requested, running)) {
    return { action: "reuse", partition: requested };
  }

  if (!identityVerified) {
    if (running || remembered) {
      return {
        action: "refuse",
        reason: "offline-switch-requires-authentication",
      };
    }

    return { action: "refuse", reason: "no-authorized-identity" };
  }

  if (running) {
    return { action: "switch", from: running, to: requested };
  }

  return { action: "start", partition: requested, offline: false };
}

const refusalMessages = {
  "offline-switch-requires-authentication":
    "Entre online para usar esta conta neste computador. Os dados locais da conta anterior continuam salvos e intactos.",
  "no-authorized-identity":
    "Este computador ainda não tem dados locais para esta conta. Conecte-se à internet para preparar o modo offline.",
} as const satisfies Record<LocalPartitionRefusal, string>;

export function describeLocalPartitionRefusal(reason: LocalPartitionRefusal) {
  return refusalMessages[reason];
}
