import type { OutboxRejectionCode } from "@calibra-facil/contracts/outbox-rejections";
import {
  SYNC_COMMAND_OPERATIONS,
  SYNC_OPERATIONS,
  type SyncCommandOperation,
} from "@calibra-facil/contracts";
import type { PermissionCheck } from "@calibra-facil/auth/access";
import { isPermissionCheck } from "../../lib/permission-check";
import {
  type MemberData,
  getEffectivePermissionRole,
  hasPermissionLocally,
} from "../../middleware/permission";

export function syncOperationPermission(
  operation: SyncCommandOperation,
): PermissionCheck {
  const { permission } = SYNC_OPERATIONS[operation];
  if (!isPermissionCheck(permission)) {
    throw new Error(
      `The push-operation table gives ${operation} a permission that is not an access-control statement.`,
    );
  }
  return permission;
}

for (const operation of SYNC_COMMAND_OPERATIONS) {
  syncOperationPermission(operation);
}

export const SYNC_ATTACHMENT_PERMISSION: PermissionCheck =
  syncOperationPermission("create_local_attachment");

export function memberForEventUnit(
  member: Pick<MemberData, "role" | "activeUnitId" | "accessibleUnits">,
  event: { unitId: number | null; payload?: unknown },
): Pick<MemberData, "role" | "unitRole"> {
  const payloadUnit =
    event.payload && typeof event.payload === "object"
      ? Reflect.get(event.payload, "unitId")
      : undefined;
  const unitId =
    event.unitId ??
    (typeof payloadUnit === "number" ? payloadUnit : null) ??
    member.activeUnitId;
  const unitRole =
    unitId === null
      ? null
      : (member.accessibleUnits.find((unit) => unit.id === unitId)?.role ??
        null);
  return { role: member.role, unitRole };
}

export type SyncPermissionDecision =
  | { allowed: true }
  | { allowed: false; code: OutboxRejectionCode; reason: string };

export function authorizeSyncOperation(
  member: Pick<MemberData, "role" | "unitRole">,
  operation: SyncCommandOperation,
): SyncPermissionDecision {
  const permission = syncOperationPermission(operation);
  const role = getEffectivePermissionRole(member, permission);
  if (hasPermissionLocally(role, permission)) return { allowed: true };

  return {
    allowed: false,
    code: "SYNC_PERMISSION_DENIED",
    reason: `Role ${role} may not send ${operation} (requires ${describePermission(permission)}).`,
  };
}

function describePermission(permission: PermissionCheck): string {
  return Object.entries(permission)
    .map(([resource, actions]) => `${resource}:${(actions ?? []).join(",")}`)
    .join(" ");
}
