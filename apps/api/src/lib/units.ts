import { slugify } from "@calibra-facil/shared/text";
import {
  memberUnitAssignment,
  organizationUnit,
  type MemberUnitRole,
} from "@calibra-facil/db/schema";
import type { RoleName } from "@calibra-facil/auth/access";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { and, asc, eq, inArray, sql, type AnyColumn } from "drizzle-orm";

type UnitScopeMode = "all" | "unit";

export type ResolvedUnit = {
  id: number;
  name: string;
  slug: string;
  role: MemberUnitRole;
};

export type ResolvedUnitScope = {
  activeUnitId: number | null;
  activeUnitName: string | null;
  accessibleUnitIds: number[];
  accessibleUnits: ResolvedUnit[];
  canAccessAllUnits: boolean;
  selectedUnitScope: UnitScopeMode;
  unitRole: MemberUnitRole | null;
};

export type UnitGovernanceMember = Pick<
  ResolvedUnitScope,
  "accessibleUnitIds" | "canAccessAllUnits" | "unitRole"
> & {
  role: RoleName;
};

export type UnitGovernanceAccess = {
  isGlobalManager: boolean;
  canManageOrganizationUnits: boolean;
  canManageAssignments: boolean;
  canManageGlobalRoles: boolean;
  canViewGovernance: boolean;
  canAccessConsolidatedView: boolean;
  managedUnitIds: number[];
};

export const GLOBAL_UNIT_ROLES = [
  "owner",
  "admin",
] as const satisfies readonly RoleName[];
const GLOBAL_MULTI_UNIT_ROLES = new Set<RoleName>(GLOBAL_UNIT_ROLES);
const DEFAULT_UNIT_NAME = "Matriz";
const DEFAULT_UNIT_SLUG = slugify(DEFAULT_UNIT_NAME);

function getDefaultUnitRole(role: RoleName): MemberUnitRole {
  if (role === "owner" || role === "admin") return "unit_admin";
  if (role === "technician") return "technician";
  return "member";
}

export function isUnitScopedManagementRole(
  role: RoleName,
  unitRole?: string | null,
) {
  return GLOBAL_MULTI_UNIT_ROLES.has(role) || unitRole === "unit_admin";
}

export function isGlobalUnitManager(role: RoleName) {
  return GLOBAL_MULTI_UNIT_ROLES.has(role);
}

export function getUnitGovernanceAccess(
  member: UnitGovernanceMember,
): UnitGovernanceAccess {
  const isGlobalManager = isGlobalUnitManager(member.role);
  const canManageAssignments =
    isGlobalManager || member.unitRole === "unit_admin";

  return {
    isGlobalManager,
    canManageOrganizationUnits: isGlobalManager,
    canManageAssignments,
    canManageGlobalRoles: isGlobalManager,
    canViewGovernance: canManageAssignments,
    canAccessConsolidatedView: isGlobalManager && member.canAccessAllUnits,
    managedUnitIds: member.accessibleUnitIds,
  };
}

function insertDefaultUnit(o: OrgDb, userId: string) {
  return o
    .insert(organizationUnit)
    .values({
      organizationId: o.organizationId,
      name: DEFAULT_UNIT_NAME,
      slug: DEFAULT_UNIT_SLUG,
      status: "ACTIVE",
      isDefault: true,
      createdBy: userId,
    })
    .onConflictDoNothing();
}

function selectOrganizationUnits(o: OrgDb) {
  return o
    .select({
      id: organizationUnit.id,
      name: organizationUnit.name,
      slug: organizationUnit.slug,
      status: organizationUnit.status,
    })
    .from(organizationUnit)
    .where(eq(organizationUnit.organizationId, o.organizationId))
    .orderBy(asc(organizationUnit.name));
}

async function organizationUnitsWithDefault(o: OrgDb, userId: string) {
  const units = await selectOrganizationUnits(o);
  if (units.some((unit) => unit.slug === DEFAULT_UNIT_SLUG)) return units;

  await insertDefaultUnit(o, userId);
  return selectOrganizationUnits(o);
}

function selectMemberAssignments(o: OrgDb, memberId: string) {
  return o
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
        eq(memberUnitAssignment.organizationId, o.organizationId),
        eq(memberUnitAssignment.memberId, memberId),
        eq(organizationUnit.organizationId, o.organizationId),
        eq(organizationUnit.status, "ACTIVE"),
      ),
    )
    .orderBy(asc(organizationUnit.name));
}

async function assignMemberToDefaultUnit(
  o: OrgDb,
  params: { memberId: string; memberRole: RoleName; userId: string },
) {
  const units = await organizationUnitsWithDefault(o, params.userId);
  const defaultUnit = units.find((unit) => unit.slug === DEFAULT_UNIT_SLUG);

  if (!defaultUnit) {
    throw new Error("Failed to create default organization unit");
  }

  await o
    .insert(memberUnitAssignment)
    .values({
      organizationId: o.organizationId,
      memberId: params.memberId,
      unitId: defaultUnit.id,
      role: getDefaultUnitRole(params.memberRole),
      createdBy: params.userId,
    })
    .onConflictDoNothing();
}

export async function resolveMemberUnitScope(
  o: OrgDb,
  params: {
    memberId: string;
    memberRole: RoleName;
    userId: string;
    requestedScope?: string | null;
  },
): Promise<ResolvedUnitScope> {
  const requestedScope = params.requestedScope?.trim() ?? "";
  const hasExplicitScope = requestedScope.length > 0;
  const wantsAll = requestedScope === "all";

  if (GLOBAL_MULTI_UNIT_ROLES.has(params.memberRole)) {
    const units = await organizationUnitsWithDefault(o, params.userId);

    const accessibleUnits = units
      .filter((unit) => unit.status === "ACTIVE")
      .map((unit) => ({
        id: unit.id,
        name: unit.name,
        slug: unit.slug,
        role: "unit_admin" as const,
      }));
    const accessibleUnitIds = accessibleUnits.map((unit) => unit.id);
    const requestedUnitId =
      requestedScope && requestedScope !== "all"
        ? Number.parseInt(requestedScope, 10)
        : Number.NaN;
    const activeUnit = wantsAll
      ? null
      : !hasExplicitScope
        ? (accessibleUnits[0] ?? null)
        : Number.isInteger(requestedUnitId) &&
            accessibleUnitIds.includes(requestedUnitId)
          ? (accessibleUnits.find((unit) => unit.id === requestedUnitId) ??
            null)
          : null;

    return {
      activeUnitId: wantsAll ? null : (activeUnit?.id ?? null),
      activeUnitName: wantsAll ? null : (activeUnit?.name ?? null),
      accessibleUnitIds,
      accessibleUnits,
      canAccessAllUnits: true,
      selectedUnitScope: wantsAll ? "all" : "unit",
      unitRole: wantsAll ? null : "unit_admin",
    };
  }

  let assignments = await selectMemberAssignments(o, params.memberId);

  if (assignments.length === 0) {
    await assignMemberToDefaultUnit(o, params);
    assignments = await selectMemberAssignments(o, params.memberId);
  }

  const accessibleUnits = assignments.map((assignment) => ({
    id: assignment.id,
    name: assignment.name,
    slug: assignment.slug,
    role: assignment.role,
  }));
  const accessibleUnitIds = accessibleUnits.map((unit) => unit.id);
  const requestedUnitId = requestedScope
    ? Number.parseInt(requestedScope, 10)
    : Number.NaN;
  const activeUnit = !hasExplicitScope
    ? (accessibleUnits[0] ?? null)
    : Number.isInteger(requestedUnitId) &&
        accessibleUnitIds.includes(requestedUnitId)
      ? (accessibleUnits.find((unit) => unit.id === requestedUnitId) ?? null)
      : null;

  return {
    activeUnitId: activeUnit?.id ?? null,
    activeUnitName: activeUnit?.name ?? null,
    accessibleUnitIds,
    accessibleUnits,
    canAccessAllUnits: false,
    selectedUnitScope: "unit",
    unitRole: activeUnit?.role ?? null,
  };
}

export function buildUnitScopeCondition(
  column: AnyColumn<{ data: number }>,
  scope: Pick<
    ResolvedUnitScope,
    "selectedUnitScope" | "activeUnitId" | "accessibleUnitIds"
  >,
) {
  if (scope.selectedUnitScope === "all") {
    if (scope.accessibleUnitIds.length === 0) {
      return sql`false`;
    }
    return inArray(column, scope.accessibleUnitIds);
  }

  if (scope.activeUnitId === null) {
    return sql`false`;
  }

  return eq(column, scope.activeUnitId);
}
