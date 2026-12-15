import {
  legalMetrologyAuthorizationEndpoints,
  type LegalMetrologyAuthorization,
} from "@calibra-facil/contracts";
import {
  authorizationKindHasMarkType,
  invalidMarkSupplyEntries,
  isMarkTypeId,
} from "@calibra-facil/shared/country/marks";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  legalMetrologyAuthorization,
  organization,
  organizationUnit,
} from "@calibra-facil/db/schema";
import type { LegalMetrologyAuthorizationInput } from "@calibra-facil/schemas";
import {
  calendarDateFromKey,
  calendarDateKey,
} from "@calibra-facil/shared/calendar-date";
import { subdivisionShort } from "@calibra-facil/shared/country";
import { and, asc, eq, isNull, ne } from "drizzle-orm";

import { createRouter } from "../../../server/router";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { conflict, invalid, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg, type OrgContext } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import { type AuthVariables } from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";

const PREFIX = "/api/legal-metrology/authorizations";

export const legalMetrologyAuthorizationsRouter = createRouter<{
  Variables: AuthVariables;
}>();

type Row = typeof legalMetrologyAuthorization.$inferSelect;

function dayOrNull(value: Date | null): string | null {
  return value ? calendarDateKey(value, "UTC") : null;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function serializeAuthorization(row: Row): LegalMetrologyAuthorization {
  return {
    id: row.id,
    unitId: row.unitId,
    kind: row.kind,
    authority: row.authority,
    number: row.number,
    region: row.region,
    instrumentCategories: stringList(row.instrumentCategories),
    capabilities: stringList(row.capabilities),
    validFrom: dayOrNull(row.validFrom),
    validUntil: dayOrNull(row.validUntil),
    sealIdentifiers: stringList(row.sealIdentifiers),
    markSupply: Object.fromEntries(
      Object.entries(row.markSupply).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    ),
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function checkedMarkSupply(input: LegalMetrologyAuthorizationInput) {
  const invalidTypes = invalidMarkSupplyEntries(input.markSupply).concat(
    Object.keys(input.markSupply).filter(
      (markType) =>
        !isMarkTypeId(markType) ||
        !authorizationKindHasMarkType(input.kind, markType),
    ),
  );
  if (invalidTypes.length > 0) {
    throw invalid(
      "mark_supply_model_not_allowed",
      "Esta origem não é permitida para este tipo de marca",
      { details: { markTypes: [...new Set(invalidTypes)] } },
    );
  }
  return input.markSupply;
}

function valuesOf(input: LegalMetrologyAuthorizationInput) {
  return {
    markSupply: checkedMarkSupply(input),
    kind: input.kind,
    unitId: input.unitId,
    authority: input.authority,
    number: input.number,
    region: input.region,
    instrumentCategories: input.instrumentCategories,
    capabilities: input.capabilities,
    validFrom: input.validFrom ? calendarDateFromKey(input.validFrom) : null,
    validUntil: input.validUntil ? calendarDateFromKey(input.validUntil) : null,
    sealIdentifiers: input.sealIdentifiers,
    notes: input.notes,
  };
}

async function assertUnitOfLab(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  unitId: number | null,
) {
  if (unitId === null) return;
  const [unit] = await o
    .select({ id: organizationUnit.id })
    .from(organizationUnit)
    .where(
      and(
        eq(organizationUnit.id, unitId),
        eq(organizationUnit.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!unit) throw notFound("unit_not_found", "Unidade não encontrada");
}

async function assertSinglePermissionaria(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  input: LegalMetrologyAuthorizationInput,
  exceptId: number | null,
) {
  if (input.kind !== "BR_PERMISSIONARIA" || input.unitId !== null) return;
  const [other] = await o
    .select({ id: legalMetrologyAuthorization.id })
    .from(legalMetrologyAuthorization)
    .where(
      and(
        eq(legalMetrologyAuthorization.organizationId, organizationId),
        eq(legalMetrologyAuthorization.kind, "BR_PERMISSIONARIA"),
        isNull(legalMetrologyAuthorization.unitId),
        exceptId === null
          ? undefined
          : ne(legalMetrologyAuthorization.id, exceptId),
      ),
    )
    .limit(1);
  if (other) {
    throw conflict(
      "conflict",
      "O laboratório já tem uma autorização de permissionária. Edite a que existe.",
    );
  }
}

function isLabPermissionaria(row: Pick<Row, "kind" | "unitId">): boolean {
  return row.kind === "BR_PERMISSIONARIA" && row.unitId === null;
}

async function mirrorPermissionaria(
  o: Pick<OrgDb, "update">,
  organizationId: string,
  row: Pick<Row, "number" | "region"> | null,
) {
  await o
    .update(organization)
    .set({
      permissionariaAuthorizationNumber: row?.number ?? null,
      permissionariaAuthorizationState: row?.region
        ? subdivisionShort(row.region)
        : null,
    })
    .where(eq(organization.id, organizationId));
}

async function audit(
  ctx: OrgContext,
  memberId: string,
  action: string,
  entityId: number,
  details: Record<string, unknown>,
) {
  await writeOrganizationAuditEvent(
    {
      organizationId: ctx.org,
      actorUserId: ctx.actor.userId,
      actorMemberId: memberId,
      action,
      entityType: "legal_metrology_authorization",
      entityId: String(entityId),
      details,
    },
    ctx.o,
  );
}

mount(
  legalMetrologyAuthorizationsRouter,
  PREFIX,
  legalMetrologyAuthorizationEndpoints.list,
  async (c) => {
    const organizationId = c.get("member").organizationId;
    const rows = await orgDb(organizationId).transaction((o) =>
      o
        .select()
        .from(legalMetrologyAuthorization)
        .where(eq(legalMetrologyAuthorization.organizationId, organizationId))
        .orderBy(
          asc(legalMetrologyAuthorization.kind),
          asc(legalMetrologyAuthorization.id),
        ),
    );
    return { authorizations: rows.map(serializeAuthorization) };
  },
);

mount(
  legalMetrologyAuthorizationsRouter,
  PREFIX,
  legalMetrologyAuthorizationEndpoints.create,
  async (c, { body }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      await assertUnitOfLab(ctx.o, ctx.org, body.unitId);
      await assertSinglePermissionaria(ctx.o, ctx.org, body, null);
      const [created] = await ctx.o
        .insert(legalMetrologyAuthorization)
        .values({
          organizationId: ctx.org,
          ...valuesOf(body),
          createdBy: ctx.actor.userId,
        })
        .returning();
      if (!created) throw invalid("invalid_request", "Falha ao salvar");
      if (isLabPermissionaria(created)) {
        await mirrorPermissionaria(ctx.o, ctx.org, created);
      }
      const serialized = serializeAuthorization(created);
      await audit(
        ctx,
        member.id,
        "organization.legal_metrology_authorization.created",
        created.id,
        { after: serialized },
      );
      return serialized;
    });
  },
);

mount(
  legalMetrologyAuthorizationsRouter,
  PREFIX,
  legalMetrologyAuthorizationEndpoints.update,
  async (c, { params, body }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const [before] = await ctx.o
        .select()
        .from(legalMetrologyAuthorization)
        .where(
          and(
            eq(legalMetrologyAuthorization.id, params.id),
            eq(legalMetrologyAuthorization.organizationId, ctx.org),
          ),
        )
        .limit(1);
      if (!before) throw notFound("not_found", "Autorização não encontrada");
      await assertUnitOfLab(ctx.o, ctx.org, body.unitId);
      await assertSinglePermissionaria(ctx.o, ctx.org, body, before.id);
      const [updated] = await ctx.o
        .update(legalMetrologyAuthorization)
        .set(valuesOf(body))
        .where(
          and(
            eq(legalMetrologyAuthorization.id, before.id),
            eq(legalMetrologyAuthorization.organizationId, ctx.org),
          ),
        )
        .returning();
      if (!updated) throw notFound("not_found", "Autorização não encontrada");
      if (isLabPermissionaria(updated)) {
        await mirrorPermissionaria(ctx.o, ctx.org, updated);
      } else if (isLabPermissionaria(before)) {
        await mirrorPermissionaria(ctx.o, ctx.org, null);
      }
      const serialized = serializeAuthorization(updated);
      await audit(
        ctx,
        member.id,
        "organization.legal_metrology_authorization.updated",
        updated.id,
        { before: serializeAuthorization(before), after: serialized },
      );
      return serialized;
    });
  },
);

mount(
  legalMetrologyAuthorizationsRouter,
  PREFIX,
  legalMetrologyAuthorizationEndpoints.delete,
  async (c, { params }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const [deleted] = await ctx.o
        .delete(legalMetrologyAuthorization)
        .where(
          and(
            eq(legalMetrologyAuthorization.id, params.id),
            eq(legalMetrologyAuthorization.organizationId, ctx.org),
          ),
        )
        .returning();
      if (!deleted) throw notFound("not_found", "Autorização não encontrada");
      if (isLabPermissionaria(deleted)) {
        await mirrorPermissionaria(ctx.o, ctx.org, null);
      }
      await audit(
        ctx,
        member.id,
        "organization.legal_metrology_authorization.deleted",
        deleted.id,
        { before: serializeAuthorization(deleted) },
      );
      return { deleted: true as const };
    });
  },
);
