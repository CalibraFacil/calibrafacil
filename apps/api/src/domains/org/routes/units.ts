import { createRouter } from "../../../server/router";
import { slugify } from "@calibra-facil/shared/text";
import { unitEndpoints } from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  member,
  memberUnitAssignment,
  type MemberUnitRole,
  organization,
  organizationEventLog,
  organizationUnit,
  user,
} from "@calibra-facil/db/schema";
import { and, asc, count, desc, eq, inArray, ne } from "drizzle-orm";
import { ORGANIZATION_UNIT_MACHINE } from "@calibra-facil/schemas/machines";
import {
  type AuthVariables,
  type MemberData,
  getGovernanceAccess,
  requireLabProtected,
  requireOrgType,
} from "../../../middleware/permission";
import { mount } from "../../../lib/endpoint-mount";
import { addressColumnsDualWrite } from "../../../lib/party-address";
import {
  listIdentifiersByOwner,
  listPartyIdentifiers,
  replacePartyIdentifiers,
  syncLegacyIdentifier,
  type PartyIdentifierRecord,
} from "../../../lib/party-identifiers";
import type { UpdateUnitSchema } from "@calibra-facil/schemas";
import { normalizeIdentifier } from "@calibra-facil/shared/country";
import type { z } from "zod";
import { orgDb } from "../../../lib/org-db";
import { isUniqueViolation } from "../../../lib/db-errors";
import {
  conflict,
  forbidden,
  invalid,
  notFound,
} from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";
import {
  CALIBRATION_APPROVER_ROLES,
  roleIsOneOf,
} from "@calibra-facil/auth/access";

type UpdateUnitInput = z.infer<typeof UpdateUnitSchema>;

function identifierSummary(records: readonly PartyIdentifierRecord[]) {
  return records.map((record) => ({
    scheme: record.scheme,
    value: record.value,
    isPrimary: record.isPrimary,
  }));
}

function sameIdentifierList(
  a: readonly PartyIdentifierRecord[],
  b: readonly PartyIdentifierRecord[],
): boolean {
  return (
    JSON.stringify(identifierSummary(a)) ===
    JSON.stringify(identifierSummary(b))
  );
}

function isCalibrationApprover(role: string): boolean {
  return roleIsOneOf(role, CALIBRATION_APPROVER_ROLES);
}

const CALIBRATING_BODY_FIELDS = [
  "legalName",
  "cnpj",
  "street",
  "number",
  "complement",
  "neighbourhood",
  "city",
  "state",
  "cep",
  "country",
  "postalCode",
  "subdivision",
  "locality",
  "cityCode",
  "unitDetail",
] as const;

type CalibratingBodyInput = NonNullable<UpdateUnitInput["calibratingBody"]>;

function cnpjFromIdentifierInputs(
  identifiers: NonNullable<CalibratingBodyInput["identifiers"]>,
): string | null {
  const cnpj =
    identifiers.find(
      (identifier) => identifier.scheme === "BR_CNPJ" && identifier.isPrimary,
    ) ?? identifiers.find((identifier) => identifier.scheme === "BR_CNPJ");
  return cnpj ? normalizeIdentifier("BR_CNPJ", cnpj.value) || null : null;
}

function calibratingBodyChanges(
  body: CalibratingBodyInput,
  labCountry: string | null,
): Partial<Record<(typeof CALIBRATING_BODY_FIELDS)[number], string | null>> {
  const country = body.country === undefined ? labCountry : body.country;
  const next: Partial<
    Record<(typeof CALIBRATING_BODY_FIELDS)[number], string | null>
  > = {
    legalName: body.legalName,
    street: body.street,
    number: body.number,
    complement: body.complement,
    city: body.city,
    country: body.country,
    cityCode: body.cityCode,
    unitDetail: body.unitDetail,
    cnpj:
      body.identifiers !== undefined
        ? cnpjFromIdentifierInputs(body.identifiers)
        : body.cnpj,
    ...addressColumnsDualWrite(
      {
        cep: body.cep,
        neighbourhood: body.neighbourhood,
        state: body.state,
        postalCode: body.postalCode,
        locality: body.locality,
        subdivision: body.subdivision,
      },
      country,
    ),
  };
  return next;
}

async function withUnitIdentifiers<T extends { id: number }>(
  organizationId: string,
  units: readonly T[],
): Promise<Array<T & { identifiers: PartyIdentifierRecord[] }>> {
  const byUnit = await orgDb(organizationId).transaction((o) =>
    listIdentifiersByOwner(
      o,
      "unit",
      units.map((unit) => unit.id),
    ),
  );
  return units.map((unit) => ({
    ...unit,
    identifiers: byUnit.get(unit.id) ?? [],
  }));
}

async function requireLabUnit(
  id: number,
  organizationId: string,
  o: Pick<OrgDb, "select">,
) {
  const [existing] = await o
    .select()
    .from(organizationUnit)
    .where(
      and(
        eq(organizationUnit.id, id),
        eq(organizationUnit.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!existing) throw notFound("unit_not_found", "Unidade não encontrada");
  return existing;
}

async function requireLabMember(
  memberId: string,
  organizationId: string,
  o: Pick<OrgDb, "select">,
) {
  const [targetMember] = await o
    .select({ id: member.id, role: member.role })
    .from(member)
    .where(
      and(eq(member.id, memberId), eq(member.organizationId, organizationId)),
    )
    .limit(1);
  if (!targetMember) {
    throw notFound("member_not_found", "Membro não encontrado");
  }
  return targetMember;
}

async function allocateUnitSlug(
  o: Pick<OrgDb, "select">,
  params: {
    organizationId: string;
    name: string;
    excludeId?: number;
  },
) {
  const baseSlug = slugify(params.name) || "unit";

  for (let attempt = 1; attempt <= 100; attempt += 1) {
    const candidate = attempt === 1 ? baseSlug : `${baseSlug}-${attempt}`;
    const [existing] = await o
      .select({ id: organizationUnit.id })
      .from(organizationUnit)
      .where(
        and(
          eq(organizationUnit.organizationId, params.organizationId),
          eq(organizationUnit.slug, candidate),
          params.excludeId
            ? ne(organizationUnit.id, params.excludeId)
            : undefined,
        ),
      )
      .limit(1);

    if (!existing) {
      return candidate;
    }
  }

  throw new Error("Nao foi possivel gerar um slug unico para a unidade");
}

function getViewerAccess(c: { get: (key: "member") => MemberData }) {
  const memberData = c.get("member");
  return {
    memberData,
    viewer: getGovernanceAccess(memberData),
  };
}

function dedupeUnitAssignments(
  assignments: Array<{ unitId: number; role: MemberUnitRole }>,
) {
  return Array.from(
    new Map(
      assignments.map((assignment) => [assignment.unitId, assignment]),
    ).values(),
  );
}

function getScopeSummary(
  memberData: MemberData,
  viewer: ReturnType<typeof getGovernanceAccess>,
) {
  const activeUnit = memberData.accessibleUnits.find(
    (unit) => unit.id === memberData.activeUnitId,
  );

  const effectiveRole =
    memberData.role === "owner" || memberData.role === "admin"
      ? "global_manager"
      : memberData.unitRole === "unit_admin"
        ? "unit_admin"
        : memberData.unitRole === "technician"
          ? "technician"
          : "member";

  return {
    isConsolidated: memberData.selectedUnitScope === "all",
    activeUnitId: memberData.activeUnitId,
    activeUnitName: activeUnit?.name ?? memberData.activeUnitName,
    accessibleUnitsCount: memberData.accessibleUnits.length,
    managedUnitsCount: viewer.managedUnitIds.length,
    effectiveRole,
    effectiveRoleLabel:
      effectiveRole === "global_manager"
        ? "Administrador global"
        : effectiveRole === "unit_admin"
          ? "Administrador de unidade"
          : effectiveRole === "technician"
            ? "Técnico"
            : "Membro",
    label:
      memberData.selectedUnitScope === "all"
        ? "Visão consolidada"
        : (activeUnit?.name ?? memberData.activeUnitName ?? "Unidade ativa"),
    description:
      memberData.selectedUnitScope === "all"
        ? "Operando em visão consolidada para todas as unidades acessíveis."
        : activeUnit
          ? `Operando com foco operacional em ${activeUnit.name}.`
          : "Selecione uma unidade para operar.",
  };
}

const PREFIX = "/api/units";

export const unitsRouter = createRouter<{ Variables: AuthVariables }>();

const labGovernance = [...requireLabProtected, requireOrgType("LAB")];

mount(unitsRouter, PREFIX, unitEndpoints.getDashboardUnits, async (c) => {
  const { memberData, viewer } = getViewerAccess(c);

  return {
    activeUnitId: memberData.activeUnitId,
    activeUnitName: memberData.activeUnitName,
    selectedUnitScope: memberData.selectedUnitScope,
    canAccessAllUnits: memberData.canAccessAllUnits,
    viewer,
    scopeSummary: getScopeSummary(memberData, viewer),
    data: memberData.accessibleUnits,
  };
});
mount(
  unitsRouter,
  PREFIX,
  unitEndpoints.listAdminUnits,
  labGovernance,
  async (c) => {
    const { memberData, viewer } = getViewerAccess(c);

    if (!viewer.canViewGovernance) {
      throw forbidden("forbidden", "Permissão insuficiente");
    }

    const units = await orgDb(memberData.organizationId).transaction((o) =>
      o
        .select({
          id: organizationUnit.id,
          name: organizationUnit.name,
          slug: organizationUnit.slug,
          status: organizationUnit.status,
          isDefault: organizationUnit.isDefault,
          createdAt: organizationUnit.createdAt,
          archivedAt: organizationUnit.archivedAt,
          legalName: organizationUnit.legalName,
          cnpj: organizationUnit.cnpj,
          street: organizationUnit.street,
          number: organizationUnit.number,
          complement: organizationUnit.complement,
          neighbourhood: organizationUnit.neighbourhood,
          city: organizationUnit.city,
          state: organizationUnit.state,
          cep: organizationUnit.cep,
          country: organizationUnit.country,
          postalCode: organizationUnit.postalCode,
          subdivision: organizationUnit.subdivision,
          locality: organizationUnit.locality,
          cityCode: organizationUnit.cityCode,
          unitDetail: organizationUnit.unitDetail,
        })
        .from(organizationUnit)
        .where(
          and(
            eq(organizationUnit.organizationId, memberData.organizationId),
            viewer.isGlobalManager
              ? undefined
              : inArray(organizationUnit.id, viewer.managedUnitIds),
          ),
        )
        .orderBy(asc(organizationUnit.name)),
    );

    return {
      data: await withUnitIdentifiers(memberData.organizationId, units),
      viewer,
    };
  },
);

mount(
  unitsRouter,
  PREFIX,
  unitEndpoints.createAdminUnit,
  labGovernance,
  async (c, { body: input }) => {
    const { memberData, viewer } = getViewerAccess(c);

    if (!viewer.canManageOrganizationUnits) {
      throw forbidden(
        "forbidden",
        "Apenas administradores globais podem criar unidades",
      );
    }

    const created = await withOrg(
      memberData.organizationId,
      requestActor(c),
      async (ctx) => {
        let unit: typeof organizationUnit.$inferSelect | undefined;

        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            [unit] = await ctx.o.transaction(async (o) => {
              const slug = await allocateUnitSlug(o, {
                organizationId: memberData.organizationId,
                name: input.name,
              });

              const rows = await o
                .insert(organizationUnit)
                .values({
                  organizationId: memberData.organizationId,
                  name: input.name,
                  slug,
                  status: "ACTIVE",
                  isDefault: false,
                  createdBy: ctx.actor.userId,
                })
                .returning();

              const [inserted] = rows;
              if (inserted) {
                await o.insert(organizationEventLog).values({
                  organizationId: memberData.organizationId,
                  unitId: inserted.id,
                  actorUserId: ctx.actor.userId,
                  actorMemberId: memberData.id,
                  action: "unit.created",
                  entityType: "organization_unit",
                  entityId: String(inserted.id),
                  details: {
                    name: input.name,
                    slug: inserted.slug,
                  },
                });
              }

              return rows;
            });
            break;
          } catch (error) {
            if (!isUniqueViolation(error) || attempt === 1) {
              throw error;
            }
          }
        }

        return unit;
      },
    );

    if (!created) {
      throw new Error("Falha ao criar unidade");
    }

    return { ...created, identifiers: [] };
  },
);

mount(
  unitsRouter,
  PREFIX,
  unitEndpoints.updateAdminUnit,
  labGovernance,
  async (c, { params, body: input }) => {
    const { memberData, viewer } = getViewerAccess(c);
    const id = Number.parseInt(params.id, 10);

    if (!viewer.canManageOrganizationUnits) {
      throw forbidden(
        "forbidden",
        "Apenas administradores globais podem atualizar unidades",
      );
    }

    if (!Number.isInteger(id)) {
      throw invalid("invalid_request", "ID inválido");
    }

    const { existing, labCountry } = await orgDb(
      memberData.organizationId,
    ).transaction(async (o) => {
      const unit = await requireLabUnit(id, memberData.organizationId, o);
      const [lab] = await o
        .select({ country: organization.country })
        .from(organization)
        .where(eq(organization.id, memberData.organizationId))
        .limit(1);
      return { existing: unit, labCountry: lab?.country ?? null };
    });

    if (input.status === "ARCHIVED" && existing.isDefault) {
      throw invalid(
        "unit_default_not_archivable",
        "A unidade padrão não pode ser arquivada",
      );
    }

    const updateData: Partial<typeof existing> = {};
    const renamed = Boolean(input.name && input.name !== existing.name);
    if (input.name && renamed) {
      updateData.name = input.name;
    }

    if (input.status && input.status !== existing.status) {
      updateData.status = ORGANIZATION_UNIT_MACHINE.requireTransition(
        existing.status,
        input.status === "ARCHIVED" ? "archive" : "reactivate",
        input.status,
      );
      updateData.archivedAt = input.status === "ARCHIVED" ? new Date() : null;
    }

    const bodyBefore: Record<string, string | null> = {};
    const bodyAfter: Record<string, string | null> = {};
    const bodyChanges = input.calibratingBody
      ? calibratingBodyChanges(input.calibratingBody, labCountry)
      : {};
    for (const field of CALIBRATING_BODY_FIELDS) {
      const next = bodyChanges[field];
      if (next === undefined || next === existing[field]) continue;
      bodyBefore[field] = existing[field];
      bodyAfter[field] = next;
      updateData[field] = next;
    }

    const identifierInputs = input.calibratingBody?.identifiers;
    const legacyCnpj =
      identifierInputs === undefined && "cnpj" in bodyAfter
        ? bodyAfter.cnpj
        : undefined;
    const writesIdentifiers =
      identifierInputs !== undefined || legacyCnpj !== undefined;

    if (Object.keys(updateData).length === 0 && !writesIdentifiers) {
      const [withIdentifiers] = await withUnitIdentifiers(
        memberData.organizationId,
        [existing],
      );
      return withIdentifiers ?? { ...existing, identifiers: [] };
    }

    const updated = await withOrg(
      memberData.organizationId,
      requestActor(c),
      async (ctx) => {
        let result:
          | (typeof existing & { identifiers: PartyIdentifierRecord[] })
          | undefined;

        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            [result] = await ctx.o.transaction(async (o) => {
              if (input.name && renamed) {
                updateData.slug = await allocateUnitSlug(o, {
                  organizationId: memberData.organizationId,
                  name: input.name,
                  excludeId: id,
                });
              }

              const unitFilter = and(
                eq(organizationUnit.id, id),
                eq(organizationUnit.status, existing.status),
              );
              const rows =
                Object.keys(updateData).length === 0
                  ? await o.select().from(organizationUnit).where(unitFilter)
                  : await o
                      .update(organizationUnit)
                      .set(updateData)
                      .where(unitFilter)
                      .returning();
              if (rows.length === 0) return [];

              const identifiersBefore = await listPartyIdentifiers(o, {
                kind: "unit",
                unitId: id,
              });
              let identifiersAfter = identifiersBefore;
              if (identifierInputs !== undefined) {
                identifiersAfter = await replacePartyIdentifiers(
                  o,
                  { kind: "unit", unitId: id },
                  identifierInputs,
                  ctx.actor.userId,
                );
              } else if (legacyCnpj !== undefined) {
                identifiersAfter = await syncLegacyIdentifier(
                  o,
                  { kind: "unit", unitId: id },
                  legacyCnpj,
                  ctx.actor.userId,
                );
              }
              const identifierDetails = sameIdentifierList(
                identifiersBefore,
                identifiersAfter,
              )
                ? {}
                : {
                    identifiersBefore: identifierSummary(identifiersBefore),
                    identifiersAfter: identifierSummary(identifiersAfter),
                  };

              await o.insert(organizationEventLog).values({
                organizationId: memberData.organizationId,
                unitId: id,
                actorUserId: ctx.actor.userId,
                actorMemberId: memberData.id,
                action:
                  input.status === "ARCHIVED"
                    ? "unit.archived"
                    : input.status === "ACTIVE" &&
                        existing.status === "ARCHIVED"
                      ? "unit.reactivated"
                      : "unit.updated",
                entityType: "organization_unit",
                entityId: String(id),
                details: {
                  before: {
                    name: existing.name,
                    slug: existing.slug,
                    status: existing.status,
                    ...bodyBefore,
                  },
                  after: updateData,
                  ...identifierDetails,
                },
              });

              return rows.map((row) => ({
                ...row,
                identifiers: identifiersAfter,
              }));
            });
            break;
          } catch (error) {
            if (!isUniqueViolation(error) || attempt === 1) {
              throw error;
            }
          }
        }

        return result;
      },
    );

    if (!updated) {
      throw conflict(
        "concurrent_update",
        "A unidade foi alterada por outra pessoa. Recarregue e tente novamente.",
      );
    }

    return updated;
  },
);

mount(
  unitsRouter,
  PREFIX,
  unitEndpoints.listAdminMembers,
  labGovernance,
  async (c) => {
    const { memberData, viewer } = getViewerAccess(c);

    if (!viewer.canViewGovernance) {
      throw forbidden("forbidden", "Permissão insuficiente");
    }

    return orgDb(memberData.organizationId).transaction(async (o) => {
      const assignments = await o
        .select({
          memberId: memberUnitAssignment.memberId,
          unitId: memberUnitAssignment.unitId,
          role: memberUnitAssignment.role,
          unitName: organizationUnit.name,
        })
        .from(memberUnitAssignment)
        .innerJoin(
          organizationUnit,
          eq(memberUnitAssignment.unitId, organizationUnit.id),
        )
        .where(
          and(
            eq(memberUnitAssignment.organizationId, memberData.organizationId),
            eq(organizationUnit.organizationId, memberData.organizationId),
            viewer.isGlobalManager
              ? undefined
              : inArray(memberUnitAssignment.unitId, viewer.managedUnitIds),
          ),
        )
        .orderBy(asc(organizationUnit.name));

      const visibleMemberIds = viewer.isGlobalManager
        ? null
        : Array.from(
            new Set(assignments.map((assignment) => assignment.memberId)),
          );

      const members =
        visibleMemberIds && visibleMemberIds.length === 0
          ? []
          : await o
              .select({
                id: member.id,
                userId: member.userId,
                role: member.role,
                name: user.name,
                email: user.email,
                createdAt: member.createdAt,
              })
              .from(member)
              .innerJoin(user, eq(member.userId, user.id))
              .where(
                and(
                  eq(member.organizationId, memberData.organizationId),
                  visibleMemberIds
                    ? inArray(member.id, visibleMemberIds)
                    : undefined,
                ),
              )
              .orderBy(asc(user.name));

      const assignmentsByMember = new Map<
        string,
        Array<{
          unitId: number;
          role: MemberUnitRole;
          unitName: string;
        }>
      >();

      for (const assignment of assignments) {
        const current = assignmentsByMember.get(assignment.memberId) ?? [];
        current.push({
          unitId: assignment.unitId,
          role: assignment.role,
          unitName: assignment.unitName,
        });
        assignmentsByMember.set(assignment.memberId, current);
      }

      return {
        viewer,
        data: members.map((item) => ({
          ...item,
          assignments: assignmentsByMember.get(item.id) ?? [],
        })),
      };
    });
  },
);

mount(
  unitsRouter,
  PREFIX,
  unitEndpoints.listAdminActivity,
  labGovernance,
  async (c) => {
    const { memberData, viewer } = getViewerAccess(c);

    if (!viewer.canViewGovernance) {
      throw forbidden("forbidden", "Permissão insuficiente");
    }

    return orgDb(memberData.organizationId).transaction(async (o) => {
      const events = await o
        .select({
          id: organizationEventLog.id,
          action: organizationEventLog.action,
          entityType: organizationEventLog.entityType,
          entityId: organizationEventLog.entityId,
          unitId: organizationEventLog.unitId,
          details: organizationEventLog.details,
          createdAt: organizationEventLog.createdAt,
          actorUserId: organizationEventLog.actorUserId,
          actorUserName: user.name,
          actorUserEmail: user.email,
          unitName: organizationUnit.name,
        })
        .from(organizationEventLog)
        .leftJoin(user, eq(organizationEventLog.actorUserId, user.id))
        .leftJoin(
          organizationUnit,
          eq(organizationEventLog.unitId, organizationUnit.id),
        )
        .where(
          eq(organizationEventLog.organizationId, memberData.organizationId),
        )
        .orderBy(desc(organizationEventLog.createdAt))
        .limit(80);

      const filteredEvents = viewer.isGlobalManager
        ? events
        : events.filter((event) => {
            if (event.unitId && viewer.managedUnitIds.includes(event.unitId)) {
              return true;
            }

            const scopedUnitIds = Array.isArray(event.details?.scopedUnitIds)
              ? event.details.scopedUnitIds
                  .map((value) => Number(value))
                  .filter((value) => Number.isInteger(value))
              : [];

            return scopedUnitIds.some((unitId) =>
              viewer.managedUnitIds.includes(unitId),
            );
          });

      return {
        viewer,
        data: filteredEvents.slice(0, 20).map((event) => ({
          id: event.id,
          action: event.action,
          entityType: event.entityType,
          entityId: event.entityId,
          createdAt: event.createdAt,
          details: event.details,
          unit: event.unitId
            ? {
                id: event.unitId,
                name: event.unitName ?? "Unidade removida",
              }
            : null,
          actorUser: event.actorUserId
            ? {
                id: event.actorUserId,
                name: event.actorUserName ?? "Usuário removido",
                email: event.actorUserEmail ?? null,
              }
            : null,
        })),
      };
    });
  },
);

mount(
  unitsRouter,
  PREFIX,
  unitEndpoints.updateMemberAssignments,
  labGovernance,
  async (c, { params, body: input }) => {
    const { memberData, viewer } = getViewerAccess(c);
    const targetMemberId = params.memberId;

    if (!viewer.canManageAssignments) {
      throw forbidden(
        "forbidden",
        "Permissão insuficiente para editar atribuições",
      );
    }

    const dedupedAssignments = dedupeUnitAssignments(input.assignments);

    await withOrg(memberData.organizationId, requestActor(c), async (ctx) => {
      const targetMember = await requireLabMember(
        targetMemberId,
        memberData.organizationId,
        ctx.o,
      );

      if (
        !viewer.isGlobalManager &&
        ["owner", "admin"].includes(targetMember.role)
      ) {
        throw forbidden(
          "forbidden",
          "Papéis globais não podem ser gerenciados por administradores de unidade",
        );
      }

      const unitIds = dedupedAssignments.map((assignment) => assignment.unitId);

      if (
        !viewer.isGlobalManager &&
        unitIds.some((unitId) => !viewer.managedUnitIds.includes(unitId))
      ) {
        throw forbidden(
          "forbidden",
          "Uma ou mais unidades estão fora do seu escopo de gestão",
        );
      }

      const units =
        unitIds.length === 0
          ? []
          : await ctx.o
              .select({ id: organizationUnit.id })
              .from(organizationUnit)
              .where(
                and(
                  eq(
                    organizationUnit.organizationId,
                    memberData.organizationId,
                  ),
                  inArray(organizationUnit.id, unitIds),
                ),
              );

      if (units.length !== unitIds.length) {
        throw invalid(
          "invalid_request",
          "Uma ou mais unidades informadas são inválidas",
        );
      }

      const existingAssignments = await ctx.o
        .select({
          unitId: memberUnitAssignment.unitId,
          role: memberUnitAssignment.role,
        })
        .from(memberUnitAssignment)
        .where(
          and(
            eq(memberUnitAssignment.organizationId, memberData.organizationId),
            eq(memberUnitAssignment.memberId, targetMemberId),
          ),
        );

      const editableUnitIds = viewer.isGlobalManager
        ? existingAssignments
            .map((assignment) => assignment.unitId)
            .concat(unitIds)
        : viewer.managedUnitIds;

      const scopedEditableUnitIds = Array.from(new Set(editableUnitIds));
      const scopedUnitIds = Array.from(
        new Set(
          existingAssignments
            .map((assignment) => assignment.unitId)
            .concat(unitIds),
        ),
      );

      if (scopedEditableUnitIds.length > 0) {
        await ctx.o
          .delete(memberUnitAssignment)
          .where(
            and(
              eq(memberUnitAssignment.memberId, targetMemberId),
              eq(
                memberUnitAssignment.organizationId,
                memberData.organizationId,
              ),
              inArray(memberUnitAssignment.unitId, scopedEditableUnitIds),
            ),
          );
      }

      if (dedupedAssignments.length > 0) {
        await ctx.o.insert(memberUnitAssignment).values(
          dedupedAssignments.map((assignment) => ({
            organizationId: memberData.organizationId,
            memberId: targetMemberId,
            unitId: assignment.unitId,
            role: assignment.role,
            createdBy: ctx.actor.userId,
          })),
        );
      }

      await ctx.o.insert(organizationEventLog).values({
        organizationId: memberData.organizationId,
        actorUserId: ctx.actor.userId,
        actorMemberId: memberData.id,
        action: "unit.assignments.updated",
        entityType: "member",
        entityId: targetMemberId,
        details: {
          managedUnitIds: viewer.managedUnitIds,
          scopedUnitIds,
          before: existingAssignments,
          after: dedupedAssignments,
        },
      });
    });

    return { success: true as const };
  },
);

mount(
  unitsRouter,
  PREFIX,
  unitEndpoints.updateMemberRole,
  labGovernance,
  async (c, { params, body: input }) => {
    const { memberData, viewer } = getViewerAccess(c);
    const targetMemberId = params.memberId;

    if (!viewer.canManageGlobalRoles) {
      throw forbidden(
        "forbidden",
        "Apenas administradores globais podem alterar papéis globais",
      );
    }

    await withOrg(memberData.organizationId, requestActor(c), async (ctx) => {
      const targetMember = await requireLabMember(
        targetMemberId,
        memberData.organizationId,
        ctx.o,
      );

      if (targetMember.role === "owner") {
        throw invalid(
          "invalid_request",
          "O proprietário da organização não pode ser alterado aqui",
        );
      }

      if (targetMember.role === input.role) {
        return;
      }

      if (
        isCalibrationApprover(targetMember.role) &&
        !isCalibrationApprover(input.role)
      ) {
        const [remainingApprovers] = await ctx.o
          .select({ value: count() })
          .from(member)
          .where(
            and(
              eq(member.organizationId, memberData.organizationId),
              ne(member.id, targetMemberId),
              inArray(member.role, CALIBRATION_APPROVER_ROLES),
            ),
          );

        if ((remainingApprovers?.value ?? 0) === 0) {
          throw conflict(
            "LAST_CALIBRATION_APPROVER",
            "Não é possível rebaixar o último membro capaz de aprovar calibrações. A organização precisa manter ao menos um aprovador (separação de funções).",
          );
        }
      }

      await ctx.o
        .update(member)
        .set({ role: input.role })
        .where(eq(member.id, targetMemberId));

      await ctx.o.insert(organizationEventLog).values({
        organizationId: memberData.organizationId,
        actorUserId: ctx.actor.userId,
        actorMemberId: memberData.id,
        action: "member.role.updated",
        entityType: "member",
        entityId: targetMemberId,
        details: {
          before: { role: targetMember.role },
          after: { role: input.role },
        },
      });
    });

    return { success: true as const };
  },
);
