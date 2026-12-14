import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  commercialAgreement,
  member,
  memberUnitAssignment,
  organizationUnit,
  service,
  serviceOrder,
  calibrationJob,
} from "@calibra-facil/db/schema";
import { CALIBRATION_EXECUTOR_ROLES } from "@calibra-facil/auth/access";
import { and, eq, exists, inArray, or } from "drizzle-orm";
import { GLOBAL_UNIT_ROLES } from "./units";

type TenantRefsExecutor = Pick<OrgExecutor, "select">;

function uniqueValues<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

async function findOrganizationMember(
  organizationId: string,
  userId: string,
  executor: TenantRefsExecutor,
) {
  const [row] = await executor
    .select({ id: member.id, role: member.role })
    .from(member)
    .where(
      and(eq(member.userId, userId), eq(member.organizationId, organizationId)),
    )
    .limit(1);
  return row ?? null;
}

export async function userIsOrganizationMember(
  organizationId: string,
  userId: string,
  executor: TenantRefsExecutor,
) {
  return (
    (await findOrganizationMember(organizationId, userId, executor)) !== null
  );
}

const ASSIGNABLE_UNIT_ROLES = ["technician", "unit_admin"] as const;

export function assignableMemberCondition(
  params: { organizationId: string; unitId: number | null },
  executor: TenantRefsExecutor,
) {
  const { organizationId, unitId } = params;
  return and(
    eq(member.organizationId, organizationId),
    inArray(member.role, [...CALIBRATION_EXECUTOR_ROLES]),
    unitId === null
      ? undefined
      : or(
          inArray(member.role, [...GLOBAL_UNIT_ROLES]),
          exists(
            executor
              .select({ id: memberUnitAssignment.id })
              .from(memberUnitAssignment)
              .where(
                and(
                  eq(memberUnitAssignment.memberId, member.id),
                  eq(memberUnitAssignment.organizationId, organizationId),
                  eq(memberUnitAssignment.unitId, unitId),
                  inArray(memberUnitAssignment.role, [
                    ...ASSIGNABLE_UNIT_ROLES,
                  ]),
                ),
              ),
          ),
        ),
  );
}

export async function isAssignableTechnician(
  params: { organizationId: string; userId: string; unitId: number | null },
  executor: TenantRefsExecutor,
) {
  const [found] = await executor
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.userId, params.userId),
        assignableMemberCondition(params, executor),
      ),
    )
    .limit(1);
  return found !== undefined;
}

export async function unitsBelongToOrganization(
  organizationId: string,
  unitIds: readonly number[],
  executor: TenantRefsExecutor,
) {
  const ids = uniqueValues(unitIds);
  if (ids.length === 0) return true;
  const rows = await executor
    .select({ id: organizationUnit.id })
    .from(organizationUnit)
    .where(
      and(
        eq(organizationUnit.organizationId, organizationId),
        inArray(organizationUnit.id, ids),
      ),
    );
  return rows.length === ids.length;
}

export async function servicesBelongToOrganization(
  organizationId: string,
  serviceIds: readonly number[],
  executor: TenantRefsExecutor,
) {
  const ids = uniqueValues(serviceIds);
  if (ids.length === 0) return true;
  const rows = await executor
    .select({ id: service.id })
    .from(service)
    .where(
      and(eq(service.organizationId, organizationId), inArray(service.id, ids)),
    );
  return rows.length === ids.length;
}

export async function agreementBelongsToOrganization(
  organizationId: string,
  agreementId: number,
  executor: TenantRefsExecutor,
) {
  const [row] = await executor
    .select({ id: commercialAgreement.id })
    .from(commercialAgreement)
    .where(
      and(
        eq(commercialAgreement.id, agreementId),
        eq(commercialAgreement.organizationId, organizationId),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function serviceOrderBelongsToOrganization(
  organizationId: string,
  serviceOrderId: number,
  executor: TenantRefsExecutor,
) {
  const [row] = await executor
    .select({ id: serviceOrder.id })
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.id, serviceOrderId),
        eq(serviceOrder.organizationId, organizationId),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function calibrationJobBelongsToOrganization(
  organizationId: string,
  jobId: number,
  executor: TenantRefsExecutor,
) {
  const [row] = await executor
    .select({ id: calibrationJob.id })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.id, jobId),
        eq(calibrationJob.organizationId, organizationId),
      ),
    )
    .limit(1);
  return Boolean(row);
}
