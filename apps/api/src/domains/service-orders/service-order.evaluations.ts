import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  serviceOrder,
  serviceOrderEvaluation,
  serviceOrderQuote,
} from "@calibra-facil/db/schema";
import { SERVICE_ORDER_MACHINE } from "@calibra-facil/schemas/machines";
import { and, eq, ne } from "drizzle-orm";
import { conflict, notFound } from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";
import { recordServiceOrderEvent } from "./service-order-workflow";
import { buildUnitScopeCondition } from "../../lib/units";
import { userIsOrganizationMember } from "../../lib/tenant-refs";
import {
  serviceOrderNotFound,
  serviceOrderTechnicianRefused,
} from "./service-order-errors";
import type { ServiceOrderScope } from "./service-order-scope";

type EvaluationRow = typeof serviceOrderEvaluation.$inferSelect;
type EvaluationInsert = typeof serviceOrderEvaluation.$inferInsert;

export async function createServiceOrderEvaluation(
  ctx: OrgContext,
  scope: ServiceOrderScope,
  serviceOrderId: number,
  values: {
    technicianId?: string | null;
    diagnosis: string;
    detectedIssues?: EvaluationInsert["detectedIssues"];
    recommendedAction: EvaluationInsert["recommendedAction"];
    requiresQuote: boolean;
    requiresClientApproval: boolean;
    calibrationRecommended: boolean;
    photos: EvaluationInsert["photos"];
    internalNotes?: string | null;
    clientVisibleNotes?: string | null;
  },
) {
  const [order] = await ctx.o
    .select()
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.id, serviceOrderId),
        eq(serviceOrder.organizationId, ctx.org),
        buildUnitScopeCondition(serviceOrder.unitId, scope),
      ),
    )
    .limit(1);
  if (!order) throw serviceOrderNotFound();

  const [existingEvaluation] = await ctx.o
    .select({ id: serviceOrderEvaluation.id })
    .from(serviceOrderEvaluation)
    .where(eq(serviceOrderEvaluation.serviceOrderId, serviceOrderId))
    .limit(1);
  if (existingEvaluation) {
    throw conflict(
      "service_order_evaluation_exists",
      "Avaliação já registrada. Edite a avaliação existente.",
    );
  }
  if (!SERVICE_ORDER_MACHINE.canTransition(order.status, "evaluate")) {
    throw conflict(
      "status_transition_conflict",
      "A OS não está em uma etapa que aceite avaliação",
    );
  }

  if (
    values.technicianId &&
    values.technicianId !== ctx.actor.userId &&
    !(await userIsOrganizationMember(ctx.org, values.technicianId, ctx.o))
  ) {
    throw serviceOrderTechnicianRefused();
  }

  const technicianId = values.technicianId ?? ctx.actor.userId;
  const nextStatus = values.requiresQuote
    ? "awaiting_quote_approval"
    : values.calibrationRecommended
      ? "awaiting_calibration"
      : "ready_for_pickup";

  const [moved] = await ctx.o
    .update(serviceOrder)
    .set({
      status: SERVICE_ORDER_MACHINE.requireTransition(
        order.status,
        "evaluate",
        nextStatus,
      ),
      evaluatedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(serviceOrder.id, serviceOrderId),
        eq(serviceOrder.status, order.status),
      ),
    )
    .returning({ id: serviceOrder.id });
  if (!moved) {
    throw conflict(
      "status_transition_conflict",
      "A OS não está em uma etapa que aceite avaliação",
    );
  }

  const [created] = await ctx.o
    .insert(serviceOrderEvaluation)
    .values({
      organizationId: ctx.org,
      serviceOrderId,
      technicianId,
      diagnosis: values.diagnosis,
      detectedIssues: values.detectedIssues ?? null,
      recommendedAction: values.recommendedAction,
      requiresQuote: values.requiresQuote,
      requiresClientApproval: values.requiresClientApproval,
      calibrationRecommended: values.calibrationRecommended,
      photos: values.photos,
      internalNotes: values.internalNotes ?? null,
      clientVisibleNotes: values.clientVisibleNotes ?? null,
    })
    .returning();
  await recordServiceOrderEvent(
    {
      organizationId: order.organizationId,
      unitId: order.unitId,
      serviceOrderId,
      actorType: "lab_user",
      actorId: ctx.actor.userId,
      eventType: "service_order.evaluation_completed",
      metadata: { evaluationId: created?.id },
      oldValue: { status: order.status },
      newValue: { status: nextStatus },
    },
    ctx.o,
  );

  return created;
}

async function hasQuoteLeftTheLab(o: OrgDb, serviceOrderId: number) {
  const [sentQuote] = await o
    .select({ id: serviceOrderQuote.id })
    .from(serviceOrderQuote)
    .where(
      and(
        eq(serviceOrderQuote.serviceOrderId, serviceOrderId),
        ne(serviceOrderQuote.status, "draft"),
      ),
    )
    .limit(1);

  return Boolean(sentQuote);
}

export async function updateServiceOrderEvaluation(
  ctx: OrgContext,
  scope: ServiceOrderScope,
  serviceOrderId: number,
  evaluationId: number,
  values: Partial<EvaluationRow>,
  revisionReason?: string | null,
) {
  const evaluationNotFound = () =>
    notFound("service_order_evaluation_not_found", "Avaliação não encontrada");

  const [existingEvaluation] = await ctx.o
    .select({
      id: serviceOrderEvaluation.id,
      diagnosis: serviceOrderEvaluation.diagnosis,
      recommendedAction: serviceOrderEvaluation.recommendedAction,
      organizationId: serviceOrder.organizationId,
      unitId: serviceOrder.unitId,
      orderStatus: serviceOrder.status,
    })
    .from(serviceOrderEvaluation)
    .innerJoin(
      serviceOrder,
      eq(serviceOrderEvaluation.serviceOrderId, serviceOrder.id),
    )
    .where(
      and(
        eq(serviceOrder.id, serviceOrderId),
        eq(serviceOrder.organizationId, ctx.org),
        buildUnitScopeCondition(serviceOrder.unitId, scope),
        eq(serviceOrderEvaluation.id, evaluationId),
      ),
    )
    .limit(1);
  if (!existingEvaluation) throw evaluationNotFound();

  if (
    values.technicianId &&
    values.technicianId !== ctx.actor.userId &&
    !(await userIsOrganizationMember(ctx.org, values.technicianId, ctx.o))
  ) {
    throw serviceOrderTechnicianRefused();
  }

  const reason = revisionReason?.trim();
  const locked = await hasQuoteLeftTheLab(ctx.o, serviceOrderId);
  if (locked && !reason) {
    throw conflict(
      "service_order_evaluation_reason_required",
      "Informe o motivo da revisão: o orçamento enviado ao cliente se baseia nesta avaliação",
    );
  }

  const [row] = await ctx.o
    .update(serviceOrderEvaluation)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(serviceOrderEvaluation.id, evaluationId))
    .returning();

  if (!row) throw evaluationNotFound();

  await recordServiceOrderEvent(
    {
      organizationId: existingEvaluation.organizationId,
      unitId: existingEvaluation.unitId,
      serviceOrderId,
      actorType: "lab_user",
      actorId: ctx.actor.userId,
      eventType: "service_order.evaluation_updated",
      oldValue: {
        diagnosis: existingEvaluation.diagnosis,
        recommendedAction: existingEvaluation.recommendedAction,
      },
      newValue: {
        diagnosis: row.diagnosis,
        recommendedAction: row.recommendedAction,
      },
      metadata: {
        orderStatus: existingEvaluation.orderStatus,
        locked,
        ...(reason ? { revisionReason: reason } : {}),
      },
    },
    ctx.o,
  );

  return row;
}
