import {
  assetModelApprovalEndpoints,
  type AssetModelApproval,
} from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { asset, assetModelApproval } from "@calibra-facil/db/schema";
import { parseNumericRouteIdentifier } from "@calibra-facil/shared/route-identifiers";
import { and, asc, eq, isNull } from "drizzle-orm";

import { createRouter } from "../../../server/router";
import { conflict, forbidden, notFound } from "../../../lib/domain-errors";
import { isUniqueViolation } from "../../../lib/db-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import { buildUnitScopeCondition } from "../../../lib/units";
import {
  type AuthVariables,
  type MemberData,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";

const PREFIX = "/api/assets";

export const assetModelApprovalsRouter = createRouter<{
  Variables: AuthVariables;
}>();

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Row = typeof assetModelApproval.$inferSelect;

function serialize(row: Row): AssetModelApproval {
  return {
    id: row.id,
    kind: row.kind,
    number: row.number,
    issuer: row.issuer,
    url: row.url,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

function requireLab(member: MemberData) {
  if (member.organizationType !== "LAB") {
    throw forbidden("forbidden", "Acesso negado");
  }
}

async function findAssetId(
  o: Pick<OrgDb, "select">,
  member: MemberData,
  identifier: string,
): Promise<number> {
  const numeric = parseNumericRouteIdentifier(identifier);
  const match =
    numeric !== null
      ? eq(asset.id, numeric)
      : UUID.test(identifier)
        ? eq(asset.publicId, identifier)
        : null;
  if (match === null) throw notFound("asset_not_found", "Ativo não encontrado");
  const [found] = await o
    .select({ id: asset.id })
    .from(asset)
    .where(
      and(
        match,
        eq(asset.labOrganizationId, member.organizationId),
        buildUnitScopeCondition(asset.unitId, member),
        isNull(asset.deletedAt),
      ),
    )
    .limit(1);
  if (!found) throw notFound("asset_not_found", "Ativo não encontrado");
  return found.id;
}

mount(
  assetModelApprovalsRouter,
  PREFIX,
  assetModelApprovalEndpoints.list,
  async (c, { params }) => {
    const member = c.get("member");
    requireLab(member);
    return orgDb(member.organizationId).transaction(async (o) => {
      const assetId = await findAssetId(o, member, params.id);
      const rows = await o
        .select()
        .from(assetModelApproval)
        .where(
          and(
            eq(assetModelApproval.assetId, assetId),
            eq(assetModelApproval.organizationId, member.organizationId),
          ),
        )
        .orderBy(asc(assetModelApproval.kind), asc(assetModelApproval.id));
      return { approvals: rows.map(serialize) };
    });
  },
);

mount(
  assetModelApprovalsRouter,
  PREFIX,
  assetModelApprovalEndpoints.create,
  async (c, { params, body }) => {
    const member = c.get("member");
    requireLab(member);
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const assetId = await findAssetId(ctx.o, member, params.id);
      try {
        const [created] = await ctx.o
          .insert(assetModelApproval)
          .values({
            organizationId: ctx.org,
            assetId,
            kind: body.kind,
            number: body.number,
            issuer: body.issuer,
            url: body.url,
            notes: body.notes,
            createdBy: ctx.actor.userId,
          })
          .returning();
        if (!created) throw notFound("asset_not_found", "Ativo não encontrado");
        const serialized = serialize(created);
        await ctx.audit("asset", assetId, {
          action: "model_approval_added",
          changes: { modelApproval: { old: null, new: serialized } },
        });
        return serialized;
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw conflict(
            "conflict",
            "Esta aprovação de modelo já está no instrumento",
          );
        }
        throw error;
      }
    });
  },
);

mount(
  assetModelApprovalsRouter,
  PREFIX,
  assetModelApprovalEndpoints.delete,
  async (c, { params }) => {
    const member = c.get("member");
    requireLab(member);
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const assetId = await findAssetId(ctx.o, member, params.id);
      const [deleted] = await ctx.o
        .delete(assetModelApproval)
        .where(
          and(
            eq(assetModelApproval.id, params.approvalId),
            eq(assetModelApproval.assetId, assetId),
            eq(assetModelApproval.organizationId, ctx.org),
          ),
        )
        .returning();
      if (!deleted) throw notFound("not_found", "Aprovação não encontrada");
      await ctx.audit("asset", assetId, {
        action: "model_approval_removed",
        changes: { modelApproval: { old: serialize(deleted), new: null } },
      });
      return { deleted: true as const };
    });
  },
);
