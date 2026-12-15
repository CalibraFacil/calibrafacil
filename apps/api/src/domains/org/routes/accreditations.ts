import { createRouter } from "../../../server/router";
import { accreditationEndpoints } from "@calibra-facil/contracts";
import {
  laboratoryAccreditation,
  organization,
} from "@calibra-facil/db/schema";
import type { LaboratoryAccreditationValues } from "@calibra-facil/schemas";
import { calendarDateFromKey } from "@calibra-facil/shared/calendar-date";
import { accreditationMarkKey } from "@calibra-facil/shared/storage-keys";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { writeComplianceAuditEvent } from "../../../lib/compliance-audit";
import { invalid, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { sniffRasterImage } from "../../../lib/image-sniff";
import { withOrg, type OrgContext } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import {
  createR2Client,
  deleteFromR2,
  resolveBucketName,
  resolveReadBucketName,
  uploadToR2,
  type R2Env,
} from "../../../lib/storage";
import {
  type AuthVariables,
  requireLabProtected,
  requireOrgType,
  requireRole,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import {
  labTimeZoneOf,
  listAccreditationDtos,
  mirrorPrimaryAccreditation,
  readAccreditationRows,
  scopeLineCounts,
  toAccreditationDto,
  type LaboratoryAccreditationRow,
} from "../accreditations";

const PREFIX = "/api/organization";
const MAX_MARK_FILE_SIZE = 2 * 1024 * 1024;
const MAX_ACCREDITATIONS = 50;

export const accreditationsRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: R2Env;
}>();

function accreditationNotFound() {
  return notFound("not_found", "Acreditação não encontrada");
}

function originOf(url: string): string {
  return new URL(url).origin;
}

function rowValues(values: LaboratoryAccreditationValues) {
  return {
    bodyCode: values.bodyCode,
    bodyName: values.bodyCode === "other" ? values.bodyName : null,
    number: values.number,
    scopeLabel: values.scopeLabel,
    unitId: values.unitId,
    grantedAt: values.grantedAt ? calendarDateFromKey(values.grantedAt) : null,
    validFrom: values.validFrom ? calendarDateFromKey(values.validFrom) : null,
    validUntil: values.validUntil
      ? calendarDateFromKey(values.validUntil)
      : null,
    active: values.active,
    scopeUrl: values.scopeUrl,
    combinedMarkAuthorized: values.combinedMarkAuthorized,
    markOnLabels: values.markOnLabels,
  };
}

function auditSummary(row: LaboratoryAccreditationRow | null) {
  if (!row) return null;
  return {
    id: row.id,
    bodyCode: row.bodyCode,
    bodyName: row.bodyName,
    number: row.number,
    scopeLabel: row.scopeLabel,
    unitId: row.unitId,
    active: row.active,
    grantedAt: row.grantedAt?.toISOString() ?? null,
    validFrom: row.validFrom?.toISOString() ?? null,
    validUntil: row.validUntil?.toISOString() ?? null,
    markImage: row.markImageKey !== null,
    combinedMarkImage: row.combinedMarkImageKey !== null,
    combinedMarkAuthorized: row.combinedMarkAuthorized,
    markOnLabels: row.markOnLabels,
  };
}

async function audit(
  ctx: OrgContext,
  change: string,
  before: LaboratoryAccreditationRow | null,
  after: LaboratoryAccreditationRow | null,
  ipAddress: string | null,
) {
  await writeComplianceAuditEvent(
    {
      organizationId: ctx.org,
      unitId: after?.unitId ?? before?.unitId ?? null,
      action: "accreditation.list_changed",
      entityType: "organization_accreditation",
      entityId: String(after?.id ?? before?.id ?? ""),
      changes: {
        change,
        before: auditSummary(before),
        after: auditSummary(after),
      },
      performedBy: ctx.actor.userId,
      ipAddress,
    },
    ctx.o,
  );
}

async function findRow(
  ctx: OrgContext,
  id: number,
): Promise<LaboratoryAccreditationRow> {
  const [row] = await ctx.o
    .select()
    .from(laboratoryAccreditation)
    .where(
      and(
        eq(laboratoryAccreditation.id, id),
        eq(laboratoryAccreditation.organizationId, ctx.org),
      ),
    )
    .limit(1);
  if (!row) throw accreditationNotFound();
  return row;
}

async function dtoOf(
  ctx: OrgContext,
  row: LaboratoryAccreditationRow,
  origin: string,
) {
  const [counts, timeZone] = await Promise.all([
    scopeLineCounts(ctx.o, ctx.org),
    labTimeZoneOf(ctx.o, ctx.org),
  ]);
  return toAccreditationDto(row, {
    origin,
    timeZone,
    scopeLineCount: counts.get(row.id) ?? 0,
  });
}

mount(
  accreditationsRouter,
  PREFIX,
  accreditationEndpoints.list,
  [...requireLabProtected, requireOrgType("LAB")],
  async (c) => {
    const organizationId = c.get("member").organizationId;
    const origin = originOf(c.req.url);
    return orgDb(organizationId).transaction(async (o) => ({
      accreditations: await listAccreditationDtos(o, organizationId, origin),
    }));
  },
);

mount(
  accreditationsRouter,
  PREFIX,
  accreditationEndpoints.create,
  [requireRole(["admin", "owner"]), requireOrgType("LAB")],
  async (c, { body }) => {
    const member = c.get("member");
    const origin = originOf(c.req.url);
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const existing = await readAccreditationRows(ctx.o, ctx.org);
      if (existing.length >= MAX_ACCREDITATIONS) {
        throw invalid("invalid_request", "Limite de acreditações atingido");
      }
      const position =
        existing.reduce((max, row) => Math.max(max, row.position), -1) + 1;
      const [created] = await ctx.o
        .insert(laboratoryAccreditation)
        .values({
          organizationId: ctx.org,
          ...rowValues(body),
          position,
          createdBy: ctx.actor.userId,
        })
        .returning();
      if (!created) throw accreditationNotFound();
      await mirrorPrimaryAccreditation(ctx.o, ctx.org);
      await audit(ctx, "created", null, created, ctx.actor.ipAddress);
      return dtoOf(ctx, created, origin);
    });
  },
);

mount(
  accreditationsRouter,
  PREFIX,
  accreditationEndpoints.update,
  [requireRole(["admin", "owner"]), requireOrgType("LAB")],
  async (c, { params, body }) => {
    const member = c.get("member");
    const origin = originOf(c.req.url);
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const before = await findRow(ctx, params.id);
      const [after] = await ctx.o
        .update(laboratoryAccreditation)
        .set(rowValues(body))
        .where(
          and(
            eq(laboratoryAccreditation.id, before.id),
            eq(laboratoryAccreditation.organizationId, ctx.org),
          ),
        )
        .returning();
      if (!after) throw accreditationNotFound();
      await mirrorPrimaryAccreditation(ctx.o, ctx.org);
      await audit(ctx, "updated", before, after, ctx.actor.ipAddress);
      return dtoOf(ctx, after, origin);
    });
  },
);

mount(
  accreditationsRouter,
  PREFIX,
  accreditationEndpoints.remove,
  [requireRole(["admin", "owner"]), requireOrgType("LAB")],
  async (c, { params }) => {
    const member = c.get("member");
    const removedKeys = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const before = await findRow(ctx, params.id);
        await ctx.o
          .delete(laboratoryAccreditation)
          .where(
            and(
              eq(laboratoryAccreditation.id, before.id),
              eq(laboratoryAccreditation.organizationId, ctx.org),
            ),
          );
        await mirrorPrimaryAccreditation(ctx.o, ctx.org);
        await audit(ctx, "removed", before, null, ctx.actor.ipAddress);
        return [before.markImageKey, before.combinedMarkImageKey];
      },
    );
    await deleteStoredMarks(c.env, removedKeys);
    return { success: true as const };
  },
);

mount(
  accreditationsRouter,
  PREFIX,
  accreditationEndpoints.reorder,
  [requireRole(["admin", "owner"]), requireOrgType("LAB")],
  async (c, { body }) => {
    const member = c.get("member");
    const origin = originOf(c.req.url);
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const rows = await readAccreditationRows(ctx.o, ctx.org);
      const known = new Set(rows.map((row) => row.id));
      const ids = body.ids.filter((id) => known.has(id));
      if (ids.length !== rows.length || new Set(ids).size !== ids.length) {
        throw invalid(
          "invalid_request",
          "A nova ordem precisa listar cada acreditação uma vez",
        );
      }
      for (const [position, id] of ids.entries()) {
        await ctx.o
          .update(laboratoryAccreditation)
          .set({ position })
          .where(
            and(
              eq(laboratoryAccreditation.id, id),
              eq(laboratoryAccreditation.organizationId, ctx.org),
            ),
          );
      }
      await mirrorPrimaryAccreditation(ctx.o, ctx.org);
      await audit(ctx, "reordered", null, null, ctx.actor.ipAddress);
      return {
        accreditations: await listAccreditationDtos(ctx.o, ctx.org, origin),
      };
    });
  },
);

async function deleteStoredMarks(
  env: R2Env,
  keys: ReadonlyArray<string | null>,
): Promise<void> {
  const present = keys.filter((key): key is string => Boolean(key));
  if (present.length === 0) return;
  const client = createR2Client(env);
  await Promise.all(
    present.map(async (key) => {
      const bucket = await resolveReadBucketName(client, env, "media", key);
      await deleteFromR2(client, bucket, key).catch(() => undefined);
    }),
  );
}

mount(
  accreditationsRouter,
  PREFIX,
  accreditationEndpoints.uploadMark,
  [requireRole(["admin", "owner"]), requireOrgType("LAB")],
  async (c, { params }) => {
    const member = c.get("member");
    const origin = originOf(c.req.url);
    const formData = await c.req.formData();
    const file = formData.get("image");
    if (!(file instanceof File)) {
      throw invalid("invalid_request", "Nenhum arquivo enviado");
    }
    if (file.size > MAX_MARK_FILE_SIZE) {
      throw invalid(
        "invalid_request",
        `Arquivo muito grande. Máximo ${MAX_MARK_FILE_SIZE / 1024 / 1024}MB.`,
      );
    }
    const buffer = await file.arrayBuffer();
    const contentType = sniffRasterImage(buffer);
    if (!contentType) {
      throw invalid(
        "invalid_request",
        "Formato inválido. Use PNG, JPG ou WebP.",
      );
    }

    const lab = orgDb(member.organizationId);
    const [org] = await lab
      .select({ slug: organization.slug })
      .from(organization)
      .where(eq(organization.id, member.organizationId))
      .limit(1);
    if (!org) throw accreditationNotFound();
    const [exists] = await lab
      .select({ id: laboratoryAccreditation.id })
      .from(laboratoryAccreditation)
      .where(
        and(
          eq(laboratoryAccreditation.id, params.id),
          eq(laboratoryAccreditation.organizationId, member.organizationId),
        ),
      )
      .limit(1);
    if (!exists) throw accreditationNotFound();

    const { bucket, key } = accreditationMarkKey({
      org: { id: member.organizationId, slug: org.slug },
      accreditationId: params.id,
      slot: params.slot,
      timestamp: Date.now(),
      uniqueId: randomUUID(),
    });
    const client = createR2Client(c.env);
    await uploadToR2(
      client,
      resolveBucketName(c.env, bucket),
      key,
      buffer,
      contentType,
    );

    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const before = await findRow(ctx, params.id);
        const [after] = await ctx.o
          .update(laboratoryAccreditation)
          .set(
            params.slot === "mark"
              ? { markImageKey: key, markImageContentType: contentType }
              : {
                  combinedMarkImageKey: key,
                  combinedMarkImageContentType: contentType,
                },
          )
          .where(
            and(
              eq(laboratoryAccreditation.id, before.id),
              eq(laboratoryAccreditation.organizationId, ctx.org),
            ),
          )
          .returning();
        if (!after) throw accreditationNotFound();
        await audit(
          ctx,
          params.slot === "mark" ? "mark_uploaded" : "combined_mark_uploaded",
          before,
          after,
          ctx.actor.ipAddress,
        );
        return {
          dto: await dtoOf(ctx, after, origin),
          previous:
            params.slot === "mark"
              ? before.markImageKey
              : before.combinedMarkImageKey,
        };
      },
    );
    await deleteStoredMarks(c.env, [result.previous]);
    return result.dto;
  },
);

mount(
  accreditationsRouter,
  PREFIX,
  accreditationEndpoints.deleteMark,
  [requireRole(["admin", "owner"]), requireOrgType("LAB")],
  async (c, { params }) => {
    const member = c.get("member");
    const origin = originOf(c.req.url);
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const before = await findRow(ctx, params.id);
        const [after] = await ctx.o
          .update(laboratoryAccreditation)
          .set(
            params.slot === "mark"
              ? { markImageKey: null, markImageContentType: null }
              : {
                  combinedMarkImageKey: null,
                  combinedMarkImageContentType: null,
                },
          )
          .where(
            and(
              eq(laboratoryAccreditation.id, before.id),
              eq(laboratoryAccreditation.organizationId, ctx.org),
            ),
          )
          .returning();
        if (!after) throw accreditationNotFound();
        await audit(
          ctx,
          params.slot === "mark" ? "mark_removed" : "combined_mark_removed",
          before,
          after,
          ctx.actor.ipAddress,
        );
        return {
          dto: await dtoOf(ctx, after, origin),
          previous:
            params.slot === "mark"
              ? before.markImageKey
              : before.combinedMarkImageKey,
        };
      },
    );
    await deleteStoredMarks(c.env, [result.previous]);
    return result.dto;
  },
);
