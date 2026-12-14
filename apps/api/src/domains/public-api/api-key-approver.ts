import { roleNameFromUnknown } from "@calibra-facil/auth/access";
import {
  member as memberTable,
  memberUnitAssignment,
  organization as organizationTable,
  organizationUnit,
} from "@calibra-facil/db/schema";
import type { RoleName } from "@calibra-facil/auth/access";
import { and, asc, eq } from "drizzle-orm";
import type { MemberData } from "../../middleware/permission";
import { isGlobalUnitManager, type ResolvedUnit } from "../../lib/units";
import type { OrgDb } from "@calibra-facil/db/for-org";

export async function resolveApiKeyApprover(
  params: {
    organizationId: string;
    userId: string;
    unitId: number;
  },
  executor: OrgDb,
): Promise<MemberData | null> {
  const [row] = await executor
    .select({
      memberId: memberTable.id,
      memberRole: memberTable.role,
      orgType: organizationTable.type,
      orgStatus: organizationTable.status,
    })
    .from(memberTable)
    .innerJoin(
      organizationTable,
      eq(memberTable.organizationId, organizationTable.id),
    )
    .where(
      and(
        eq(memberTable.userId, params.userId),
        eq(memberTable.organizationId, params.organizationId),
      ),
    )
    .limit(1);
  if (!row || row.orgType !== "LAB" || row.orgStatus === "SUSPENDED") {
    return null;
  }
  const role = roleNameFromUnknown(row.memberRole);
  const accessibleUnits: ResolvedUnit[] = isGlobalUnitManager(role)
    ? (
        await executor
          .select({
            id: organizationUnit.id,
            name: organizationUnit.name,
            slug: organizationUnit.slug,
          })
          .from(organizationUnit)
          .where(
            and(
              eq(organizationUnit.organizationId, params.organizationId),
              eq(organizationUnit.status, "ACTIVE"),
            ),
          )
          .orderBy(asc(organizationUnit.name))
      ).map((unit) => ({ ...unit, role: "unit_admin" as const }))
    : await executor
        .select({
          id: organizationUnit.id,
          name: organizationUnit.name,
          slug: organizationUnit.slug,
          role: memberUnitAssignment.role,
        })
        .from(memberUnitAssignment)
        .innerJoin(
          organizationUnit,
          eq(memberUnitAssignment.unitId, organizationUnit.id),
        )
        .where(
          and(
            eq(memberUnitAssignment.organizationId, params.organizationId),
            eq(memberUnitAssignment.memberId, row.memberId),
            eq(organizationUnit.organizationId, params.organizationId),
            eq(organizationUnit.status, "ACTIVE"),
          ),
        )
        .orderBy(asc(organizationUnit.name));
  const activeUnit =
    accessibleUnits.find((unit) => unit.id === params.unitId) ?? null;
  const unitScope = {
    activeUnitId: activeUnit?.id ?? null,
    activeUnitName: activeUnit?.name ?? null,
    accessibleUnitIds: accessibleUnits.map((unit) => unit.id),
    accessibleUnits,
    selectedUnitScope: "unit" as const,
    canAccessAllUnits: isGlobalUnitManager(role),
    unitRole: activeUnit?.role ?? null,
  };
  return {
    id: row.memberId,
    role,
    organizationId: params.organizationId,
    organizationType: "LAB",
    userId: params.userId,
    activeUnitId: unitScope.activeUnitId,
    activeUnitName: unitScope.activeUnitName,
    accessibleUnitIds: unitScope.accessibleUnitIds,
    accessibleUnits: unitScope.accessibleUnits,
    selectedUnitScope: unitScope.selectedUnitScope,
    canAccessAllUnits: unitScope.canAccessAllUnits,
    unitRole: unitScope.unitRole,
  };
}
