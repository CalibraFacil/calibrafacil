import { createRouter } from "../../../server/router";
import { visitEndpoints } from "@calibra-facil/contracts";
import { alias } from "drizzle-orm/pg-core";
import { and, count, desc, eq, exists, inArray, sql } from "drizzle-orm";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  VISIT_MACHINE,
  VISIT_RESCHEDULE_REQUEST_MACHINE,
  isVisitTerminal,
} from "@calibra-facil/schemas/machines";
import { conflict, invalid, notFound } from "../../../lib/domain-errors";
import {
  asset,
  calibrationJob,
  calibrationRequest,
  calibrationVisit,
  customer,
  user,
  visitRescheduleRequest,
} from "@calibra-facil/db/schema";
import { type AuthVariables } from "../../../middleware/permission";
import { buildUnitScopeCondition } from "../../../lib/units";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";
import { requireScopedVisit } from "../visit-access";
import { isAssignableTechnician } from "../../../lib/tenant-refs";
import { notify } from "@calibra-facil/notifications";
import { cancelJob, createCalibrationJob, jobStatusConflict } from "../../jobs";
import { formatAddress } from "@calibra-facil/shared/address";
import {
  assertAssetBelongsToVisitCustomer,
  assertGuard,
  canAddJobToVisit,
  resolveVisitJobRemoval,
} from "../visit-jobs";

const technicianUser = alias(user, "calibrationVisitTechnician");

const isTerminal = isVisitTerminal;

const VISIT_STATUS_CHANGED =
  "A visita mudou durante a operacao. Recarregue e tente novamente.";

const TECHNICIAN_REFUSED = "Tecnico nao encontrado ou sem permissao";

function assertVisitOpen(status: string) {
  if (isTerminal(status)) {
    throw conflict("visit_closed", "Visita ja finalizada ou cancelada");
  }
}

const RESET_CUSTOMER_CONFIRMATION = {
  customerConfirmedBy: null,
  customerConfirmedAt: null,
};

async function supersedePendingRescheduleRequests(
  tx: Pick<OrgDb, "update">,
  visitId: number,
  actorUserId: string,
) {
  await tx
    .update(visitRescheduleRequest)
    .set({
      status: "SUPERSEDED",
      resolvedBy: actorUserId,
      resolvedAt: new Date(),
    })
    .where(
      and(
        eq(visitRescheduleRequest.visitId, visitId),
        inArray(
          visitRescheduleRequest.status,
          VISIT_RESCHEDULE_REQUEST_MACHINE.allowedFrom("supersede"),
        ),
      ),
    );
}

const PREFIX = "/api/visits";

export const visitsRouter = createRouter<{ Variables: AuthVariables }>();

mount(visitsRouter, PREFIX, visitEndpoints.list, async (c, { query }) => {
  const member = c.get("member");
  const session = c.get("session");
  const { page, limit, status, technicianId, mine, rescheduleRequested } =
    query;
  const offset = (page - 1) * limit;

  return await orgDb(member.organizationId).transaction(async (o) => {
    const conditions = [
      eq(calibrationVisit.organizationId, member.organizationId),
      buildUnitScopeCondition(calibrationVisit.unitId, member),
    ];
    if (status) conditions.push(eq(calibrationVisit.status, status));
    if (mine) {
      conditions.push(eq(calibrationVisit.technicianId, session.user.id));
    } else if (technicianId) {
      conditions.push(eq(calibrationVisit.technicianId, technicianId));
    }
    if (rescheduleRequested) {
      conditions.push(
        exists(
          o
            .select({ one: sql`1` })
            .from(visitRescheduleRequest)
            .where(
              and(
                eq(visitRescheduleRequest.visitId, calibrationVisit.id),
                eq(visitRescheduleRequest.status, "PENDING"),
              ),
            ),
        ),
      );
    }
    const where = and(...conditions);

    const [countResult] = await o
      .select({ total: count() })
      .from(calibrationVisit)
      .where(where);

    const visits = await o
      .select({
        id: calibrationVisit.id,
        publicId: calibrationVisit.publicId,
        status: calibrationVisit.status,
        scheduledAt: calibrationVisit.scheduledAt,
        address: calibrationVisit.address,
        customerId: calibrationVisit.customerId,
        customerPublicId: customer.publicId,
        customerName: customer.name,
        technicianId: calibrationVisit.technicianId,
        technicianName: technicianUser.name,
        sourceRequestId: calibrationVisit.sourceRequestId,
        sourceRequestPublicId: calibrationRequest.publicId,
        createdAt: calibrationVisit.createdAt,
        customerConfirmedAt: calibrationVisit.customerConfirmedAt,
      })
      .from(calibrationVisit)
      .innerJoin(customer, eq(calibrationVisit.customerId, customer.id))
      .leftJoin(
        technicianUser,
        eq(calibrationVisit.technicianId, technicianUser.id),
      )
      .leftJoin(
        calibrationRequest,
        eq(calibrationVisit.sourceRequestId, calibrationRequest.id),
      )
      .where(where)
      .orderBy(desc(calibrationVisit.scheduledAt), desc(calibrationVisit.id))
      .limit(limit)
      .offset(offset);

    const visitIds = visits.map((visit) => visit.id);
    const jobCounts =
      visitIds.length > 0
        ? await o
            .select({
              visitId: calibrationJob.visitId,
              total: count(),
            })
            .from(calibrationJob)
            .where(inArray(calibrationJob.visitId, visitIds))
            .groupBy(calibrationJob.visitId)
        : [];
    const assetCountByVisit = new Map(
      jobCounts.map((row) => [row.visitId, row.total] as const),
    );

    const pendingReschedules =
      visitIds.length > 0
        ? await o
            .select({ visitId: visitRescheduleRequest.visitId })
            .from(visitRescheduleRequest)
            .where(
              and(
                inArray(visitRescheduleRequest.visitId, visitIds),
                eq(visitRescheduleRequest.status, "PENDING"),
              ),
            )
        : [];
    const pendingRescheduleVisitIds = new Set(
      pendingReschedules.map((row) => row.visitId),
    );

    return {
      data: visits.map((visit) => ({
        ...visit,
        assetCount: assetCountByVisit.get(visit.id) ?? 0,
        rescheduleRequested: pendingRescheduleVisitIds.has(visit.id),
      })),
      pagination: {
        page,
        limit,
        total: countResult?.total ?? 0,
        totalPages: Math.ceil((countResult?.total ?? 0) / limit),
      },
    };
  });
});

mount(visitsRouter, PREFIX, visitEndpoints.get, async (c, { params }) => {
  const member = c.get("member");
  const id = params.id;

  return await orgDb(member.organizationId).transaction(async (o) => {
    const [visit] = await o
      .select({
        id: calibrationVisit.id,
        publicId: calibrationVisit.publicId,
        status: calibrationVisit.status,
        scheduledAt: calibrationVisit.scheduledAt,
        scheduledEndAt: calibrationVisit.scheduledEndAt,
        address: calibrationVisit.address,
        notes: calibrationVisit.notes,
        customerId: calibrationVisit.customerId,
        customerPublicId: customer.publicId,
        customerName: customer.name,
        technicianId: calibrationVisit.technicianId,
        technicianName: technicianUser.name,
        sourceRequestId: calibrationVisit.sourceRequestId,
        sourceRequestPublicId: calibrationRequest.publicId,
        createdAt: calibrationVisit.createdAt,
        confirmedAt: calibrationVisit.confirmedAt,
        cancelledAt: calibrationVisit.cancelledAt,
        cancelReason: calibrationVisit.cancelReason,
        customerConfirmedAt: calibrationVisit.customerConfirmedAt,
      })
      .from(calibrationVisit)
      .innerJoin(customer, eq(calibrationVisit.customerId, customer.id))
      .leftJoin(
        technicianUser,
        eq(calibrationVisit.technicianId, technicianUser.id),
      )
      .leftJoin(
        calibrationRequest,
        eq(calibrationVisit.sourceRequestId, calibrationRequest.id),
      )
      .where(
        and(
          eq(calibrationVisit.id, id),
          eq(calibrationVisit.organizationId, member.organizationId),
          buildUnitScopeCondition(calibrationVisit.unitId, member),
        ),
      )
      .limit(1);

    if (!visit) throw notFound("visit_not_found", "Visita nao encontrada");

    const jobs = await o
      .select({
        jobId: calibrationJob.id,
        jobPublicId: calibrationJob.publicId,
        jobCode: calibrationJob.jobId,
        status: calibrationJob.status,
        assetName: asset.name,
        assetTag: asset.tag,
      })
      .from(calibrationJob)
      .innerJoin(asset, eq(calibrationJob.assetId, asset.id))
      .where(eq(calibrationJob.visitId, id))
      .orderBy(calibrationJob.id);

    const [pendingReschedule] = await o
      .select({
        id: visitRescheduleRequest.id,
        reason: visitRescheduleRequest.reason,
        preferredWindows: visitRescheduleRequest.preferredWindows,
        createdAt: visitRescheduleRequest.createdAt,
        requestedByName: user.name,
      })
      .from(visitRescheduleRequest)
      .leftJoin(user, eq(visitRescheduleRequest.requestedBy, user.id))
      .where(
        and(
          eq(visitRescheduleRequest.visitId, id),
          eq(visitRescheduleRequest.status, "PENDING"),
        ),
      )
      .limit(1);

    return {
      ...visit,
      jobs,
      pendingRescheduleRequest: pendingReschedule ?? null,
    };
  });
});

mount(
  visitsRouter,
  PREFIX,
  visitEndpoints.assign,
  async (c, { params, body }) => {
    const member = c.get("member");
    const id = params.id;
    const { technicianId } = body;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const visit = await requireScopedVisit(id, member, ctx.o);
        assertVisitOpen(visit.status);
        if (
          technicianId !== visit.technicianId &&
          !(await isAssignableTechnician(
            {
              organizationId: member.organizationId,
              userId: technicianId,
              unitId: visit.unitId,
            },
            ctx.o,
          ))
        ) {
          throw invalid("technician_not_found", TECHNICIAN_REFUSED);
        }

        const [updated] = await ctx.o
          .update(calibrationVisit)
          .set({ technicianId })
          .where(
            and(
              eq(calibrationVisit.id, id),
              eq(calibrationVisit.status, visit.status),
            ),
          )
          .returning();
        if (!updated) {
          throw conflict("status_transition_conflict", VISIT_STATUS_CHANGED);
        }

        if (technicianId !== visit.technicianId) {
          ctx.afterCommit(() =>
            notify("VISIT_SCHEDULED", {
              visitId: id,
              actorUserId: ctx.actor.userId,
            }),
          );
        }
        return updated;
      },
    );

    return updated;
  },
);

mount(
  visitsRouter,
  PREFIX,
  visitEndpoints.confirm,
  async (c, { params, body }) => {
    const member = c.get("member");
    const id = params.id;
    const input = body;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const visit = await requireScopedVisit(id, member, ctx.o);
        assertVisitOpen(visit.status);

        const scheduledAt = input.scheduledAt
          ? new Date(input.scheduledAt)
          : visit.scheduledAt;
        const technicianId = input.technicianId ?? visit.technicianId;
        if (!scheduledAt || !technicianId) {
          throw invalid(
            "invalid_request",
            "Defina a data e o técnico para confirmar a visita",
          );
        }
        if (
          technicianId !== visit.technicianId &&
          !(await isAssignableTechnician(
            {
              organizationId: member.organizationId,
              userId: technicianId,
              unitId: visit.unitId,
            },
            ctx.o,
          ))
        ) {
          throw invalid("technician_not_found", TECHNICIAN_REFUSED);
        }

        const confirmDateChanged =
          scheduledAt.getTime() !== visit.scheduledAt?.getTime();

        const [updated] = await ctx.o
          .update(calibrationVisit)
          .set({
            status: VISIT_MACHINE.requireTargetOf(visit.status, "confirm"),
            scheduledAt,
            technicianId,
            confirmedBy: ctx.actor.userId,
            confirmedAt: new Date(),
            ...(confirmDateChanged ? RESET_CUSTOMER_CONFIRMATION : {}),
          })
          .where(
            and(
              eq(calibrationVisit.id, id),
              eq(calibrationVisit.status, visit.status),
            ),
          )
          .returning();
        if (!updated) {
          throw conflict("status_transition_conflict", VISIT_STATUS_CHANGED);
        }

        if (confirmDateChanged) {
          await supersedePendingRescheduleRequests(ctx.o, id, ctx.actor.userId);
        }

        ctx.afterCommit(async () => {
          await notify("VISIT_CONFIRMED", {
            visitId: id,
            actorUserId: ctx.actor.userId,
          });
          if (technicianId !== visit.technicianId) {
            await notify("VISIT_SCHEDULED", {
              visitId: id,
              actorUserId: ctx.actor.userId,
            });
          }
        });
        return updated;
      },
    );

    return updated;
  },
);

mount(
  visitsRouter,
  PREFIX,
  visitEndpoints.reschedule,
  async (c, { params, body }) => {
    const member = c.get("member");
    const id = params.id;
    const input = body;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const visit = await requireScopedVisit(id, member, ctx.o);
        assertVisitOpen(visit.status);

        const nextScheduledAt = input.scheduledAt
          ? new Date(input.scheduledAt)
          : visit.scheduledAt;
        const dateChanged =
          nextScheduledAt?.getTime() !== visit.scheduledAt?.getTime();

        const [updated] = await ctx.o
          .update(calibrationVisit)
          .set({
            scheduledAt: nextScheduledAt,
            scheduledEndAt: input.scheduledEndAt
              ? new Date(input.scheduledEndAt)
              : visit.scheduledEndAt,
            address: input.address ?? visit.address,
            notes: input.notes ?? visit.notes,
            ...(dateChanged ? RESET_CUSTOMER_CONFIRMATION : {}),
          })
          .where(
            and(
              eq(calibrationVisit.id, id),
              eq(calibrationVisit.status, visit.status),
            ),
          )
          .returning();
        if (!updated) {
          throw conflict("status_transition_conflict", VISIT_STATUS_CHANGED);
        }

        if (dateChanged) {
          await supersedePendingRescheduleRequests(ctx.o, id, ctx.actor.userId);
          ctx.afterCommit(() =>
            notify("VISIT_RESCHEDULED", {
              visitId: id,
              actorUserId: ctx.actor.userId,
            }),
          );
        }
        return updated;
      },
    );

    return updated;
  },
);

mount(
  visitsRouter,
  PREFIX,
  visitEndpoints.cancel,
  async (c, { params, body }) => {
    const member = c.get("member");
    const id = params.id;
    const { reason } = body;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const visit = await requireScopedVisit(id, member, ctx.o);
        assertVisitOpen(visit.status);

        const [updated] = await ctx.o
          .update(calibrationVisit)
          .set({
            status: VISIT_MACHINE.requireTargetOf(visit.status, "cancel"),
            cancelledBy: ctx.actor.userId,
            cancelledAt: new Date(),
            cancelReason: reason ?? null,
          })
          .where(
            and(
              eq(calibrationVisit.id, id),
              eq(calibrationVisit.status, visit.status),
            ),
          )
          .returning();
        if (!updated) {
          throw conflict("status_transition_conflict", VISIT_STATUS_CHANGED);
        }
        await supersedePendingRescheduleRequests(ctx.o, id, ctx.actor.userId);

        ctx.afterCommit(() =>
          notify("VISIT_CANCELLED", {
            visitId: id,
            actorUserId: ctx.actor.userId,
            reason: reason ?? undefined,
          }),
        );
        return updated;
      },
    );

    return updated;
  },
);

mount(visitsRouter, PREFIX, visitEndpoints.complete, async (c, { params }) => {
  const member = c.get("member");
  const id = params.id;

  const updated = await withOrg(
    member.organizationId,
    requestActor(c),
    async (ctx) => {
      const visit = await requireScopedVisit(id, member, ctx.o);
      assertVisitOpen(visit.status);
      if (!VISIT_MACHINE.canTransition(visit.status, "complete")) {
        throw conflict(
          "status_transition_conflict",
          "Confirme a visita antes de concluí-la",
        );
      }

      const [updated] = await ctx.o
        .update(calibrationVisit)
        .set({
          status: VISIT_MACHINE.requireTargetOf(visit.status, "complete"),
        })
        .where(
          and(
            eq(calibrationVisit.id, id),
            eq(calibrationVisit.status, visit.status),
          ),
        )
        .returning();
      if (!updated) {
        throw conflict("status_transition_conflict", VISIT_STATUS_CHANGED);
      }
      await supersedePendingRescheduleRequests(ctx.o, id, ctx.actor.userId);
      return updated;
    },
  );

  return updated;
});

export const visitJobsRouter = createRouter<{ Variables: AuthVariables }>();

mount(
  visitJobsRouter,
  PREFIX,
  visitEndpoints.addJob,
  async (c, { params, body }) => {
    const member = c.get("member");
    const id = params.id;
    const { assetId, serviceId } = body;

    const newJob = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const visit = await requireScopedVisit(id, member, ctx.o);

        assertGuard(canAddJobToVisit(visit));

        const [foundAsset] = await ctx.o
          .select({ id: asset.id, customerId: asset.customerId })
          .from(asset)
          .innerJoin(customer, eq(asset.customerId, customer.id))
          .where(
            and(
              eq(asset.id, assetId),
              eq(customer.labOrganizationId, member.organizationId),
            ),
          )
          .limit(1);

        if (!foundAsset) {
          throw invalid("asset_not_found", "Ativo nao encontrado");
        }

        assertGuard(assertAssetBelongsToVisitCustomer(foundAsset, visit));

        return createCalibrationJob({
          organizationId: member.organizationId,
          unitId: visit.unitId,
          createdBy: ctx.actor.userId,
          assetId,
          serviceId,
          onsiteLocation: {
            addressText: formatAddress(visit.address),
          },
          visitId: id,
          executor: ctx.tx,
        });
      },
    );

    return newJob;
  },
);

mount(
  visitJobsRouter,
  PREFIX,
  visitEndpoints.removeJob,
  async (c, { params }) => {
    const member = c.get("member");
    const { id, jobId } = params;

    const job = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const visit = await requireScopedVisit(id, member, ctx.o);

        const [foundJob] = await ctx.o
          .select({
            id: calibrationJob.id,
            status: calibrationJob.status,
            visitId: calibrationJob.visitId,
          })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.id, jobId),
              eq(calibrationJob.organizationId, member.organizationId),
            ),
          )
          .limit(1);

        assertGuard(
          resolveVisitJobRemoval({
            visitStatus: visit.status,
            job: foundJob ?? null,
            visitId: id,
          }),
        );
        if (!foundJob) {
          throw notFound("job_not_found", "Job nao encontrado nesta visita");
        }

        const result = await cancelJob(ctx, {
          actor: {
            kind: "user",
            userId: ctx.actor.userId,
            ipAddress: ctx.actor.ipAddress,
          },
          jobId,
          organizationId: member.organizationId,
          unitScope: null,
          reason: `Instrumento removido da visita #${id}`,
          expectedStatus: foundJob.status,
        });
        switch (result.status) {
          case "not_found":
            throw notFound("job_not_found", "Job nao encontrado nesta visita");
          case "illegal_transition":
            throw conflict(
              "job_not_cancelable",
              "Apenas jobs com status DRAFT podem ser removidos da visita",
            );
          case "concurrent_update":
            throw await jobStatusConflict(jobId, ctx.o);
          case "ok":
            return result.job;
        }
      },
    );

    return job;
  },
);

async function requireVisitRescheduleRequest(
  requestId: number,
  visitId: number,
  o: Pick<OrgDb, "select">,
) {
  const [request] = await o
    .select()
    .from(visitRescheduleRequest)
    .where(
      and(
        eq(visitRescheduleRequest.id, requestId),
        eq(visitRescheduleRequest.visitId, visitId),
      ),
    )
    .limit(1);
  if (!request) {
    throw notFound(
      "visit_reschedule_request_not_found",
      "Solicitacao nao encontrada",
    );
  }
  return request;
}

const RESCHEDULE_REQUEST_RESOLVED = "Solicitacao ja resolvida";

export const visitRescheduleRequestsRouter = createRouter<{
  Variables: AuthVariables;
}>();

mount(
  visitRescheduleRequestsRouter,
  PREFIX,
  visitEndpoints.acceptRescheduleRequest,
  async (c, { params, body }) => {
    const member = c.get("member");
    const { id, requestId } = params;
    const input = body;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const visit = await requireScopedVisit(id, member, ctx.o);
        assertVisitOpen(visit.status);

        const request = await requireVisitRescheduleRequest(
          requestId,
          id,
          ctx.o,
        );
        if (
          !VISIT_RESCHEDULE_REQUEST_MACHINE.canTransition(
            request.status,
            "accept",
          )
        ) {
          throw conflict(
            "status_transition_conflict",
            RESCHEDULE_REQUEST_RESOLVED,
          );
        }

        const nextScheduledAt = new Date(input.scheduledAt);
        const [row] = await ctx.o
          .update(calibrationVisit)
          .set({
            scheduledAt: nextScheduledAt,
            scheduledEndAt: input.scheduledEndAt
              ? new Date(input.scheduledEndAt)
              : null,
            ...RESET_CUSTOMER_CONFIRMATION,
          })
          .where(
            and(
              eq(calibrationVisit.id, id),
              eq(calibrationVisit.status, visit.status),
            ),
          )
          .returning();
        if (!row) {
          throw conflict("status_transition_conflict", VISIT_STATUS_CHANGED);
        }

        const [accepted] = await ctx.o
          .update(visitRescheduleRequest)
          .set({
            status: VISIT_RESCHEDULE_REQUEST_MACHINE.requireTargetOf(
              request.status,
              "accept",
            ),
            resolvedBy: ctx.actor.userId,
            resolvedAt: new Date(),
            resolutionNote: input.resolutionNote ?? null,
          })
          .where(
            and(
              eq(visitRescheduleRequest.id, requestId),
              eq(visitRescheduleRequest.status, request.status),
            ),
          )
          .returning({ id: visitRescheduleRequest.id });
        if (!accepted) {
          throw conflict(
            "status_transition_conflict",
            RESCHEDULE_REQUEST_RESOLVED,
          );
        }

        await ctx.audit("visit", id, {
          action: "reschedule_request_accept",
          changes: {
            rescheduleRequestId: requestId,
            scheduledAt: { old: visit.scheduledAt, new: nextScheduledAt },
          },
          reason: input.resolutionNote ?? null,
        });

        ctx.afterCommit(() =>
          notify("VISIT_RESCHEDULED", {
            visitId: id,
            actorUserId: ctx.actor.userId,
          }),
        );
        return row;
      },
    );

    return updated;
  },
);

mount(
  visitRescheduleRequestsRouter,
  PREFIX,
  visitEndpoints.declineRescheduleRequest,
  async (c, { params, body }) => {
    const member = c.get("member");
    const { id, requestId } = params;
    const input = body;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        await requireScopedVisit(id, member, ctx.o);

        const request = await requireVisitRescheduleRequest(
          requestId,
          id,
          ctx.o,
        );
        if (
          !VISIT_RESCHEDULE_REQUEST_MACHINE.canTransition(
            request.status,
            "decline",
          )
        ) {
          throw conflict(
            "status_transition_conflict",
            RESCHEDULE_REQUEST_RESOLVED,
          );
        }

        const rows = await ctx.o
          .update(visitRescheduleRequest)
          .set({
            status: VISIT_RESCHEDULE_REQUEST_MACHINE.requireTargetOf(
              request.status,
              "decline",
            ),
            resolvedBy: ctx.actor.userId,
            resolvedAt: new Date(),
            resolutionNote: input.resolutionNote ?? null,
          })
          .where(
            and(
              eq(visitRescheduleRequest.id, requestId),
              eq(visitRescheduleRequest.status, request.status),
            ),
          )
          .returning();
        if (rows.length === 0) {
          throw conflict(
            "status_transition_conflict",
            RESCHEDULE_REQUEST_RESOLVED,
          );
        }

        await ctx.audit("visit", id, {
          action: "reschedule_request_decline",
          changes: { rescheduleRequestId: requestId },
          reason: input.resolutionNote ?? null,
        });

        ctx.afterCommit(() =>
          notify("VISIT_RESCHEDULE_DECLINED", {
            visitId: id,
            actorUserId: ctx.actor.userId,
            reason: input.resolutionNote ?? undefined,
          }),
        );
        return rows;
      },
    );

    return updated;
  },
);
