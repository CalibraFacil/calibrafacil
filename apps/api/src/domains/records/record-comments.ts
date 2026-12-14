import type { PermissionCheck } from "@calibra-facil/auth/access";
import type { RecordComment } from "@calibra-facil/contracts";
import { appendJobEvent } from "@calibra-facil/db/job-events";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  asset,
  calibrationJob,
  correctiveAction,
  nonConformance,
  recordComment,
  referenceStandard,
  serviceOrder,
  user,
} from "@calibra-facil/db/schema";
import type { RecordCommentType } from "@calibra-facil/shared/record-comments";
import { and, asc, eq } from "drizzle-orm";

import { forbidden, notFound } from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";
import { buildUnitScopeCondition } from "../../lib/units";
import {
  getEffectivePermissionRole,
  hasPermissionLocally,
  type MemberData,
} from "../../middleware/permission";
import { recordServiceOrderEvent } from "../service-orders";

type Reader = Pick<OrgDb, "select">;

type CommentAudit = {
  commentId: number;
  bodySha256: string;
};

type RecordKind = {
  permission: PermissionCheck;
  find: (
    o: Reader,
    member: MemberData,
    recordId: number,
  ) => Promise<{ unitId: number | null } | null>;
  audit: (
    ctx: OrgContext,
    record: { recordId: number; unitId: number | null },
    entry: CommentAudit,
  ) => Promise<void>;
};

function firstOrNull<T>(rows: readonly T[]): T | null {
  return rows[0] ?? null;
}

const KINDS: Record<RecordCommentType, RecordKind> = {
  calibration_job: {
    permission: { calibration: ["read"] },
    find: async (o, member, recordId) =>
      firstOrNull(
        await o
          .select({ unitId: calibrationJob.unitId })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.id, recordId),
              eq(calibrationJob.organizationId, member.organizationId),
              buildUnitScopeCondition(calibrationJob.unitId, member),
            ),
          )
          .limit(1),
      ),
    audit: async (ctx, record, entry) => {
      await appendJobEvent(ctx.o, {
        organizationId: ctx.org,
        jobId: record.recordId,
        actor: { kind: "user", userId: ctx.actor.userId },
        ipAddress: ctx.actor.ipAddress,
        action: "comment",
        changes: entry,
      });
    },
  },
  service_order: {
    permission: { service_order: ["read"] },
    find: async (o, member, recordId) =>
      firstOrNull(
        await o
          .select({ unitId: serviceOrder.unitId })
          .from(serviceOrder)
          .where(
            and(
              eq(serviceOrder.id, recordId),
              buildUnitScopeCondition(serviceOrder.unitId, member),
            ),
          )
          .limit(1),
      ),
    audit: async (ctx, record, entry) => {
      if (record.unitId === null) return;
      await recordServiceOrderEvent(
        {
          organizationId: ctx.org,
          unitId: record.unitId,
          serviceOrderId: record.recordId,
          actorType: "lab_user",
          actorId: ctx.actor.userId,
          eventType: "service_order.comment_added",
          metadata: entry,
          ipAddress: ctx.actor.ipAddress,
          userAgent: ctx.actor.userAgent ?? null,
        },
        ctx.o,
      );
    },
  },
  asset: {
    permission: { equipment: ["read"] },
    find: async (o, member, recordId) =>
      firstOrNull(
        await o
          .select({ unitId: asset.unitId })
          .from(asset)
          .where(
            and(
              eq(asset.id, recordId),
              buildUnitScopeCondition(asset.unitId, member),
            ),
          )
          .limit(1),
      ),
    audit: async (ctx, record, entry) => {
      await ctx.audit("asset", record.recordId, {
        action: "comment",
        changes: entry,
      });
    },
  },
  reference_standard: {
    permission: { standard: ["read"] },
    find: async (o, member, recordId) =>
      firstOrNull(
        await o
          .select({ unitId: referenceStandard.unitId })
          .from(referenceStandard)
          .where(
            and(
              eq(referenceStandard.id, recordId),
              buildUnitScopeCondition(referenceStandard.unitId, member),
            ),
          )
          .limit(1),
      ),
    audit: async (ctx, record, entry) => {
      await ctx.audit("referenceStandard", record.recordId, {
        action: "comment",
        changes: entry,
      });
    },
  },
  non_conformance: {
    permission: { non_conformance: ["read"] },
    find: async (o, _member, recordId) => {
      const row = firstOrNull(
        await o
          .select({ id: nonConformance.id })
          .from(nonConformance)
          .where(eq(nonConformance.id, recordId))
          .limit(1),
      );
      return row ? { unitId: null } : null;
    },
    audit: async (ctx, record, entry) => {
      await ctx.audit("nonConformance", record.recordId, {
        action: "comment",
        changes: entry,
      });
    },
  },
  corrective_action: {
    permission: { capa: ["read"] },
    find: async (o, _member, recordId) => {
      const row = firstOrNull(
        await o
          .select({ id: correctiveAction.id })
          .from(correctiveAction)
          .where(eq(correctiveAction.id, recordId))
          .limit(1),
      );
      return row ? { unitId: null } : null;
    },
    audit: async (ctx, record, entry) => {
      await ctx.audit("correctiveAction", record.recordId, {
        action: "comment",
        changes: entry,
      });
    },
  },
};

export function recordNotFound() {
  return notFound("record_not_found", "Registro não encontrado");
}

export function assertCanComment(
  member: MemberData,
  recordType: RecordCommentType,
): void {
  const check = KINDS[recordType].permission;
  if (!hasPermissionLocally(getEffectivePermissionRole(member, check), check)) {
    throw forbidden(
      "record_comment_forbidden",
      "Você não tem acesso a este registro",
    );
  }
}

export async function findCommentableRecord(
  o: Reader,
  member: MemberData,
  recordType: RecordCommentType,
  recordId: number,
): Promise<{ recordId: number; unitId: number | null }> {
  const found = await KINDS[recordType].find(o, member, recordId);
  if (found === null) throw recordNotFound();
  return { recordId, unitId: found.unitId };
}

type CommentRow = {
  id: number;
  recordType: RecordCommentType;
  recordId: number;
  body: string;
  authorId: string;
  authorName: string | null;
  createdAt: Date;
};

function toComment(row: CommentRow): RecordComment {
  return {
    id: row.id,
    recordType: row.recordType,
    recordId: row.recordId,
    body: row.body,
    author: { id: row.authorId, name: row.authorName },
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listRecordComments(
  o: Reader,
  recordType: RecordCommentType,
  recordId: number,
): Promise<RecordComment[]> {
  const rows = await o
    .select({
      id: recordComment.id,
      recordType: recordComment.recordType,
      recordId: recordComment.recordId,
      body: recordComment.body,
      authorId: recordComment.authorId,
      authorName: user.name,
      createdAt: recordComment.createdAt,
    })
    .from(recordComment)
    .leftJoin(user, eq(user.id, recordComment.authorId))
    .where(
      and(
        eq(recordComment.recordType, recordType),
        eq(recordComment.recordId, recordId),
      ),
    )
    .orderBy(asc(recordComment.createdAt), asc(recordComment.id));
  return rows.map(toComment);
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function addRecordComment(
  ctx: OrgContext,
  member: MemberData,
  recordType: RecordCommentType,
  recordId: number,
  body: string,
): Promise<RecordComment> {
  const record = await findCommentableRecord(
    ctx.o,
    member,
    recordType,
    recordId,
  );
  const [inserted] = await ctx.o
    .insert(recordComment)
    .values({
      organizationId: ctx.org,
      recordType,
      recordId,
      body,
      authorId: ctx.actor.userId,
      ipAddress: ctx.actor.ipAddress,
    })
    .returning({ id: recordComment.id });
  if (!inserted) throw new Error("record_comment insert returned no row");
  await KINDS[recordType].audit(ctx, record, {
    commentId: inserted.id,
    bodySha256: await sha256Hex(body),
  });
  const [created] = await ctx.o
    .select({
      id: recordComment.id,
      recordType: recordComment.recordType,
      recordId: recordComment.recordId,
      body: recordComment.body,
      authorId: recordComment.authorId,
      authorName: user.name,
      createdAt: recordComment.createdAt,
    })
    .from(recordComment)
    .leftJoin(user, eq(user.id, recordComment.authorId))
    .where(eq(recordComment.id, inserted.id));
  if (!created) throw new Error("record_comment row vanished after insert");
  return toComment(created);
}
