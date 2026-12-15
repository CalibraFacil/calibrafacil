import {
  privacyEndpoints,
  type DataSubjectRequest,
  type DataSubjectRequestDetail,
  type PrivacyDocumentLanguage,
} from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { dataSubjectRequest, organization } from "@calibra-facil/db/schema";
import { renderDataSubjectExportHtml } from "@calibra-facil/documents";
import { DATA_SUBJECT_REQUEST_MACHINE } from "@calibra-facil/schemas/machines";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import { getCountryProfile } from "@calibra-facil/shared/country";
import {
  isRetentionKeptReason,
  requestDueAt,
} from "@calibra-facil/shared/country/privacy";
import { and, desc, eq } from "drizzle-orm";

import { createRouter } from "../../../server/router";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { conflict, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg, type OrgContext } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import {
  memberTimeZone,
  type AuthVariables,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import {
  erasedSubjectDto,
  erasurePlan,
  executeErasure,
  exportSections,
  loadSubject,
  searchSubjects,
  subjectDto,
  subjectLabel,
  type LoadedSubject,
  type SubjectRef,
} from "../data-subjects";

const PREFIX = "/api/privacy";

export const dataSubjectRequestsRouter = createRouter<{
  Variables: AuthVariables;
}>();

type RequestRow = typeof dataSubjectRequest.$inferSelect;

function refOf(row: Pick<RequestRow, "subjectKind" | "subjectId">): SubjectRef {
  return { kind: row.subjectKind, id: row.subjectId };
}

async function tryLoadSubject(
  o: Pick<OrgDb, "select">,
  ref: SubjectRef,
): Promise<LoadedSubject | null> {
  try {
    return await loadSubject(o, ref);
  } catch {
    return null;
  }
}

function outcomeDto(row: RequestRow): DataSubjectRequest["outcome"] {
  if (!row.outcome) return null;
  return {
    erased: row.outcome.erased,
    kept: row.outcome.kept.flatMap((item) =>
      isRetentionKeptReason(item.reason)
        ? [{ record: item.record, count: item.count, reason: item.reason }]
        : [],
    ),
    ...(row.outcome.exported ? { exported: row.outcome.exported } : {}),
  };
}

function requestDto(
  row: RequestRow,
  subject: LoadedSubject | null,
): DataSubjectRequest {
  return {
    id: row.publicId,
    kind: row.kind,
    subject: subject ? subjectDto(subject) : erasedSubjectDto(refOf(row)),
    channel: row.channel,
    notes: row.notes,
    status: row.status,
    receivedAt: row.receivedAt.toISOString(),
    dueAt: row.dueAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    rejectedAt: row.rejectedAt?.toISOString() ?? null,
    rejectionReason: row.rejectionReason,
    outcome: outcomeDto(row),
  };
}

async function detailDto(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  row: RequestRow,
): Promise<DataSubjectRequestDetail> {
  const subject = await tryLoadSubject(o, refOf(row));
  const plan = subject
    ? await erasurePlan(o, organizationId, subject)
    : { erase: [], keep: [], holds: [] };
  return { ...requestDto(row, subject), plan };
}

async function loadRequest(
  o: Pick<OrgDb, "select">,
  publicId: string,
): Promise<RequestRow> {
  const [row] = await o
    .select()
    .from(dataSubjectRequest)
    .where(eq(dataSubjectRequest.publicId, publicId))
    .limit(1);
  if (!row)
    throw notFound("data_subject_request_not_found", "Pedido não encontrado");
  return row;
}

async function labCountry(o: Pick<OrgDb, "select">, organizationId: string) {
  const [row] = await o
    .select({ country: organization.country, name: organization.name })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return { country: row?.country ?? null, name: row?.name ?? "" };
}

function exportLanguage(country: string | null): PrivacyDocumentLanguage {
  return getCountryProfile(country).defaults.uiLocale ?? "en";
}

async function audit(
  ctx: OrgContext,
  memberId: string,
  action: string,
  row: RequestRow,
  details: Record<string, unknown>,
) {
  await writeOrganizationAuditEvent(
    {
      organizationId: ctx.org,
      actorUserId: ctx.actor.userId,
      actorMemberId: memberId,
      action,
      entityType: "data_subject_request",
      entityId: row.publicId,
      details: {
        kind: row.kind,
        subjectKind: row.subjectKind,
        subjectId: row.subjectId,
        ...details,
      },
    },
    ctx.o,
  );
}

async function settle(
  ctx: OrgContext,
  current: RequestRow,
  command: "complete" | "reject",
  values: Partial<RequestRow>,
): Promise<RequestRow> {
  if (!DATA_SUBJECT_REQUEST_MACHINE.canTransition(current.status, command)) {
    throw conflict(
      "status_transition_conflict",
      "Este pedido já foi encerrado.",
    );
  }
  const status = DATA_SUBJECT_REQUEST_MACHINE.requireTransition(
    current.status,
    command,
    command === "complete" ? "completed" : "rejected",
  );
  const [updated] = await ctx.o
    .update(dataSubjectRequest)
    .set({ ...values, status, handledByUserId: ctx.actor.userId })
    .where(
      and(
        eq(dataSubjectRequest.id, current.id),
        eq(dataSubjectRequest.status, current.status),
      ),
    )
    .returning();
  if (!updated) {
    throw conflict(
      "status_transition_conflict",
      "Este pedido mudou enquanto você o encerrava.",
    );
  }
  return updated;
}

mount(
  dataSubjectRequestsRouter,
  PREFIX,
  privacyEndpoints.subjects,
  async (c, { query }) => {
    const organizationId = c.get("member").organizationId;
    const subjects = await orgDb(organizationId).transaction((o) =>
      searchSubjects(o, query.q),
    );
    return { subjects };
  },
);

mount(
  dataSubjectRequestsRouter,
  PREFIX,
  privacyEndpoints.requests,
  async (c) => {
    const organizationId = c.get("member").organizationId;
    return orgDb(organizationId).transaction(async (o) => {
      const rows = await o
        .select()
        .from(dataSubjectRequest)
        .orderBy(
          desc(dataSubjectRequest.receivedAt),
          desc(dataSubjectRequest.id),
        )
        .limit(500);
      const requests: DataSubjectRequest[] = [];
      for (const row of rows) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        requests.push(requestDto(row, await tryLoadSubject(o, refOf(row))));
      }
      return { requests };
    });
  },
);

mount(
  dataSubjectRequestsRouter,
  PREFIX,
  privacyEndpoints.createRequest,
  async (c, { body }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const ref: SubjectRef = { kind: body.subjectKind, id: body.subjectId };
      await loadSubject(ctx.o, ref);
      const { country } = await labCountry(ctx.o, ctx.org);
      const receivedAt = new Date();
      const [created] = await ctx.o
        .insert(dataSubjectRequest)
        .values({
          organizationId: ctx.org,
          kind: body.kind,
          subjectKind: body.subjectKind,
          subjectId: body.subjectId,
          channel: body.channel,
          notes: body.notes,
          status: DATA_SUBJECT_REQUEST_MACHINE.requireTransition(
            null,
            "receive",
            "received",
          ),
          receivedAt,
          dueAt: requestDueAt(country, receivedAt),
          createdByUserId: ctx.actor.userId,
        })
        .returning();
      if (!created)
        throw new Error("data subject request insert returned no row");
      await audit(ctx, member.id, "data_subject_request.receive", created, {
        channel: body.channel,
      });
      return detailDto(ctx.o, ctx.org, created);
    });
  },
);

mount(
  dataSubjectRequestsRouter,
  PREFIX,
  privacyEndpoints.request,
  async (c, { params }) => {
    const organizationId = c.get("member").organizationId;
    return orgDb(organizationId).transaction(async (o) =>
      detailDto(o, organizationId, await loadRequest(o, params.id)),
    );
  },
);

mount(
  dataSubjectRequestsRouter,
  PREFIX,
  privacyEndpoints.completeRequest,
  async (c, { params }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const current = await loadRequest(ctx.o, params.id);
      if (
        !DATA_SUBJECT_REQUEST_MACHINE.canTransition(current.status, "complete")
      ) {
        throw conflict(
          "status_transition_conflict",
          "Este pedido já foi encerrado.",
        );
      }
      const subject = await loadSubject(ctx.o, refOf(current));
      const plan = await erasurePlan(ctx.o, ctx.org, subject);
      let outcome: NonNullable<RequestRow["outcome"]>;
      if (current.kind === "erasure") {
        if (plan.holds.length > 0) {
          throw conflict(
            "legal_hold_active",
            "Há uma retenção legal ativa sobre este titular: libere-a ou recuse o pedido com o motivo.",
          );
        }
        const { erased } = await executeErasure(ctx, subject, plan);
        outcome = { erased, kept: plan.keep };
      } else {
        const { sections } = await exportSections(
          ctx.o,
          subject,
          refOf(current),
        );
        outcome = {
          erased: [],
          kept: [],
          exported: sections.map((section) => ({
            record: section.key,
            count: section.rows.length,
          })),
        };
      }
      const updated = await settle(ctx, current, "complete", {
        completedAt: new Date(),
        outcome,
      });
      await audit(ctx, member.id, "data_subject_request.complete", updated, {
        erased: outcome.erased,
        kept: outcome.kept.map((item) => ({
          record: item.record,
          count: item.count,
          reason: item.reason,
        })),
      });
      return detailDto(ctx.o, ctx.org, updated);
    });
  },
);

mount(
  dataSubjectRequestsRouter,
  PREFIX,
  privacyEndpoints.rejectRequest,
  async (c, { params, body }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const current = await loadRequest(ctx.o, params.id);
      const updated = await settle(ctx, current, "reject", {
        rejectedAt: new Date(),
        rejectionReason: body.reason,
      });
      await audit(ctx, member.id, "data_subject_request.reject", updated, {
        reason: body.reason,
      });
      return detailDto(ctx.o, ctx.org, updated);
    });
  },
);

mount(
  dataSubjectRequestsRouter,
  PREFIX,
  privacyEndpoints.requestExport,
  async (c, { params }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const current = await loadRequest(ctx.o, params.id);
      const ref = refOf(current);
      const subject = await loadSubject(ctx.o, ref);
      const lab = await labCountry(ctx.o, ctx.org);
      const plan = await erasurePlan(ctx.o, ctx.org, subject);
      const { json, sections } = await exportSections(ctx.o, subject, ref);
      const generatedOn = calendarDateKey(new Date(), memberTimeZone(member));
      const html = renderDataSubjectExportHtml(
        {
          labName: lab.name,
          subjectLabel: subjectLabel(subject),
          generatedOn,
          sections,
          kept: plan.keep,
        },
        exportLanguage(lab.country),
      );
      await audit(ctx, member.id, "data_subject_request.export", current, {
        sections: sections.map((section) => ({
          record: section.key,
          count: section.rows.length,
        })),
      });
      return {
        fileName: `personal-data-${current.publicId}`,
        json: {
          laboratory: lab.name,
          generatedOn,
          ...json,
          keptRecords: plan.keep,
        },
        html,
      };
    });
  },
);
