import { randomUUID } from "node:crypto";
import { markEndpoints } from "@calibra-facil/contracts";
import { markAttachment, organization } from "@calibra-facil/db/schema";
import {
  markEvidenceKey,
  markEvidenceKeyBelongsTo,
} from "@calibra-facil/shared/storage-keys";
import { and, eq } from "drizzle-orm";
import { invalid, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import {
  createR2Client,
  generatePresignedUrl,
  resolveBucketName,
  resolveReadBucketName,
  uploadToR2,
  type R2Env,
} from "../../../lib/storage";
import type { AuthVariables } from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { createRouter } from "../../../server/router";
import {
  exportAccountability,
  getAccountability,
  listAccountability,
  listNotices,
  moveAccountability,
  moveNotice,
  noteAuthorityUnavailable,
} from "../mark-accountability";
import { dayFromKey } from "../mark-common";
import {
  deliveryMarkWarnings,
  getJobMarks,
  jobRefOf,
  recordEntries,
  revertEntry,
  saveSealingPoints,
} from "../mark-jobs";
import {
  closeMarks,
  collectMarks,
  distributeMarks,
  getLot,
  getOverview,
  lotSummaries,
  receiveLot,
  reinstateMarks,
} from "../mark-lots";

const PREFIX = "/api/marks";
const MAX_EVIDENCE_BYTES = 15 * 1024 * 1024;
const EVIDENCE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};

export const marksRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: R2Env;
}>();

mount(marksRouter, PREFIX, markEndpoints.getOverview, async (c) => {
  const member = c.get("member");
  const data = await orgDb(member.organizationId).transaction((o) =>
    getOverview(o, member),
  );
  return { data };
});

mount(marksRouter, PREFIX, markEndpoints.listLots, async (c, { query }) => {
  const member = c.get("member");
  const data = await orgDb(member.organizationId).transaction((o) =>
    lotSummaries(o, { markType: query.markType }),
  );
  return { data };
});

mount(marksRouter, PREFIX, markEndpoints.getLot, async (c, { params }) => {
  const member = c.get("member");
  const data = await orgDb(member.organizationId).transaction((o) =>
    getLot(o, params.id),
  );
  return { data };
});

mount(marksRouter, PREFIX, markEndpoints.receiveLot, async (c, { body }) => {
  const member = c.get("member");
  const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
    receiveLot(ctx, member, body),
  );
  return { data };
});

mount(
  marksRouter,
  PREFIX,
  markEndpoints.distributeMarks,
  async (c, { body }) => {
    const member = c.get("member");
    const moved = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      distributeMarks(ctx, member, body),
    );
    return { data: { moved } };
  },
);

mount(marksRouter, PREFIX, markEndpoints.collectMarks, async (c, { body }) => {
  const member = c.get("member");
  const moved = await withOrg(member.organizationId, requestActor(c), (ctx) =>
    collectMarks(ctx, body),
  );
  return { data: { moved } };
});

mount(marksRouter, PREFIX, markEndpoints.closeMarks, async (c, { body }) => {
  const member = c.get("member");
  const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
    closeMarks(ctx, member, body),
  );
  return { data };
});

mount(
  marksRouter,
  PREFIX,
  markEndpoints.reinstateMarks,
  async (c, { body }) => {
    const member = c.get("member");
    const moved = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      reinstateMarks(ctx, body),
    );
    return { data: { moved } };
  },
);

mount(marksRouter, PREFIX, markEndpoints.listForJob, async (c, { query }) => {
  const member = c.get("member");
  const data = await orgDb(member.organizationId).transaction((o) =>
    getJobMarks(o, member, jobRefOf(query)),
  );
  return { data };
});

mount(marksRouter, PREFIX, markEndpoints.recordEntries, async (c, { body }) => {
  const member = c.get("member");
  const data = await withOrg(
    member.organizationId,
    requestActor(c),
    async (ctx) => {
      await recordEntries(ctx, member, body, "cloud");
      return getJobMarks(ctx.o, member, jobRefOf(body));
    },
  );
  return { data };
});

mount(
  marksRouter,
  PREFIX,
  markEndpoints.revertEntry,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const ref = await revertEntry(ctx, member, params.id, body.reason);
        return getJobMarks(ctx.o, member, ref);
      },
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.saveSealingPoints,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      saveSealingPoints(ctx, member, params.assetId, body),
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.getDeliveryWarnings,
  async (c, { query }) => {
    const member = c.get("member");
    const data = await orgDb(member.organizationId).transaction((o) =>
      deliveryMarkWarnings(o, member, query.serviceOrderId),
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.listAccountability,
  async (c, { query }) => {
    const member = c.get("member");
    const data = await orgDb(member.organizationId).transaction((o) =>
      listAccountability(o, member, query.status),
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.getAccountability,
  async (c, { params }) => {
    const member = c.get("member");
    const data = await orgDb(member.organizationId).transaction((o) =>
      getAccountability(o, member, params.id),
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.markAccountabilityReported,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      moveAccountability(
        ctx,
        member,
        params.id,
        "mark_reported",
        {
          reportedAt: new Date(),
          reportedBy: member.userId,
          authorityRef: body.authorityRef,
          evidenceAttachmentId: body.evidenceAttachmentId,
        },
        null,
      ),
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.waiveAccountability,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      moveAccountability(
        ctx,
        member,
        params.id,
        "waive",
        { waiveReason: body.reason },
        body.reason,
      ),
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.reopenAccountability,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      moveAccountability(
        ctx,
        member,
        params.id,
        "reopen",
        { reportedAt: null, reportedBy: null, waiveReason: null },
        body.reason,
      ),
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.noteAuthorityUnavailable,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      noteAuthorityUnavailable(ctx, member, params.id, body),
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.exportAccountability,
  async (c, { query }) => {
    const member = c.get("member");
    const csv = await orgDb(member.organizationId).transaction((o) =>
      exportAccountability(o, member, query),
    );
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="prestacao-de-contas-${query.from}-${query.to}.csv"`,
        "cache-control": "private, no-store",
      },
    });
  },
);

mount(marksRouter, PREFIX, markEndpoints.listNotices, async (c, { query }) => {
  const member = c.get("member");
  const data = await orgDb(member.organizationId).transaction((o) =>
    listNotices(o, query.status),
  );
  return { data };
});

mount(
  marksRouter,
  PREFIX,
  markEndpoints.communicateNotice,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      moveNotice(
        ctx,
        member,
        params.id,
        "mark_communicated",
        {
          channel: body.channel,
          communicatedOn: dayFromKey(body.communicatedOn),
          communicatedBy: member.userId,
          proofAttachmentId: body.proofAttachmentId,
        },
        null,
      ),
    );
    return { data };
  },
);

mount(
  marksRouter,
  PREFIX,
  markEndpoints.dismissNotice,
  async (c, { params, body }) => {
    const member = c.get("member");
    const data = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      moveNotice(
        ctx,
        member,
        params.id,
        "dismiss",
        { dismissReason: body.reason },
        body.reason,
      ),
    );
    return { data };
  },
);

async function organizationRef(organizationId: string) {
  const [org] = await orgDb(organizationId)
    .select({ id: organization.id, slug: organization.slug })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!org) throw notFound("not_found", "Laboratório não encontrado");
  return org;
}

mount(marksRouter, PREFIX, markEndpoints.uploadAttachment, async (c) => {
  const member = c.get("member");
  const formData = await c.req.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw invalid("mark_attachment_invalid", "Nenhum arquivo enviado");
  }
  const extension = EVIDENCE_TYPES[file.type];
  if (!extension || file.size === 0 || file.size > MAX_EVIDENCE_BYTES) {
    throw invalid(
      "mark_attachment_invalid",
      "Envie um PDF ou uma foto de até 15 MB",
    );
  }
  const org = await organizationRef(member.organizationId);
  const { bucket, key } = markEvidenceKey({
    org,
    uniqueId: randomUUID(),
    extension,
  });
  await uploadToR2(
    createR2Client(c.env),
    resolveBucketName(c.env, bucket),
    key,
    await file.arrayBuffer(),
    file.type,
  );
  const data = await withOrg(
    member.organizationId,
    requestActor(c),
    async (ctx) => {
      const [row] = await ctx.o
        .insert(markAttachment)
        .values({
          organizationId: ctx.org,
          r2Key: key,
          filename: file.name.slice(0, 200) || `arquivo.${extension}`,
          contentType: file.type,
          sizeBytes: file.size,
          uploadedBy: member.userId,
        })
        .returning();
      if (!row) throw new Error("mark attachment insert returned no row");
      return {
        id: row.id,
        filename: row.filename,
        contentType: row.contentType,
        sizeBytes: row.sizeBytes,
      };
    },
  );
  return { data };
});

mount(
  marksRouter,
  PREFIX,
  markEndpoints.getAttachmentUrl,
  async (c, { params }) => {
    const member = c.get("member");
    const [row] = await orgDb(member.organizationId)
      .select()
      .from(markAttachment)
      .where(
        and(
          eq(markAttachment.id, params.id),
          eq(markAttachment.organizationId, member.organizationId),
        ),
      )
      .limit(1);
    const org = await organizationRef(member.organizationId);
    if (!row || !markEvidenceKeyBelongsTo(row.r2Key, org)) {
      throw notFound("mark_attachment_not_found", "Arquivo não encontrado");
    }
    const client = createR2Client(c.env);
    const bucket = await resolveReadBucketName(
      client,
      c.env,
      "documents",
      row.r2Key,
    );
    const url = await generatePresignedUrl(client, bucket, row.r2Key, 300);
    return { data: { url } };
  },
);
