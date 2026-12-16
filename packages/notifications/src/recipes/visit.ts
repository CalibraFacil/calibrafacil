import {
  user,
  customer,
  calibrationRequest,
  calibrationVisit,
  visitRescheduleRequest,
  organization,
  customerGroup,
} from "@calibra-facil/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { formatAddress } from "@calibra-facil/shared/address";
import { formatInstant } from "@calibra-facil/shared/format";
import { inOrg, findVisitLaboratory } from "../lab-scope";
import {
  getUserPreferences,
  getLabEmailBrand,
  getRecipientsByRole,
} from "../delivery";
import { findUserName } from "./lookups";
import type { CustomerAddress } from "@calibra-facil/db/schema";
import { recordPath } from "./record-paths";
import type { NotificationRecipes } from "./types";

function formatVisitAddressText(
  address: CustomerAddress | null,
): string | undefined {
  return formatAddress(address) || undefined;
}

function formatVisitDate(date: Date | null, timeZone: string): string {
  if (!date) return "data a confirmar";
  return formatInstant(date, "date", { timeZone });
}

async function getVisitDetails(visitId: number): Promise<{
  id: number;
  organizationId: string;
  technicianId: string | null;
  scheduledAt: Date | null;
  sourceRequestId: number | null;
  address: CustomerAddress | null;
  customerName: string;
  labName: string;
  labTimeZone: string;
  technicianName: string | null;
  requestSubmittedBy: string | null;
  requestFromPortal: boolean;
} | null> {
  const laboratoryId = await findVisitLaboratory(visitId);
  if (!laboratoryId) return null;

  const [visit] = await inOrg(laboratoryId, (o) =>
    o
      .select({
        id: calibrationVisit.id,
        organizationId: calibrationVisit.organizationId,
        technicianId: calibrationVisit.technicianId,
        scheduledAt: calibrationVisit.scheduledAt,
        sourceRequestId: calibrationVisit.sourceRequestId,
        address: calibrationVisit.address,
        customerName: customer.name,
        labName: organization.name,
        labTimeZone: organization.timeZone,
        technicianName: user.name,
        requestSubmittedBy: calibrationRequest.submittedBy,
        requestChannel: calibrationRequest.channel,
      })
      .from(calibrationVisit)
      .innerJoin(customer, eq(calibrationVisit.customerId, customer.id))
      .innerJoin(
        organization,
        eq(calibrationVisit.organizationId, organization.id),
      )
      .leftJoin(user, eq(calibrationVisit.technicianId, user.id))
      .leftJoin(
        calibrationRequest,
        eq(calibrationVisit.sourceRequestId, calibrationRequest.id),
      )
      .where(eq(calibrationVisit.id, visitId))
      .limit(1),
  );

  if (!visit) return null;
  const { requestChannel, ...rest } = visit;
  return { ...rest, requestFromPortal: requestChannel === "portal" };
}

const VISIT_LAB_STAFF_ROLES = ["owner", "admin", "operator"];

export const visitRecipes = {
  async *VISIT_SCHEDULED({ visitId, actorUserId }) {
    const visit = await getVisitDetails(visitId);
    if (!visit || !visit.technicianId) return;

    const isSelfAssignment = visit.technicianId === actorUserId;
    if (isSelfAssignment) {
      const { notifySelfActions } = await getUserPreferences(
        visit.technicianId,
      );
      if (!notifySelfActions) return;
    }

    const actorName = isSelfAssignment
      ? null
      : await findUserName(actorUserId);
    const scheduledAt = visit.scheduledAt?.toISOString() ?? null;

    yield {
      recipientUserId: visit.technicianId,
      organizationId: visit.organizationId,
      type: "VISIT_SCHEDULED",
      priority: "MEDIUM",
      content: isSelfAssignment
        ? {
            key: "visit.scheduled_self",
            customerName: visit.customerName,
            scheduledAt,
          }
        : {
            key: "visit.scheduled",
            actorName,
            customerName: visit.customerName,
            scheduledAt,
          },
      relatedEntity: {
        entityType: "visit",
        entityId: visitId,
      },
      actionUrl: "/dashboard/visits",
    };
  },

  async *VISIT_CONFIRMED({ visitId, actorUserId }) {
    const visit = await getVisitDetails(visitId);
    if (!visit || !visit.requestSubmittedBy || !visit.requestFromPortal) {
      return;
    }
    if (visit.requestSubmittedBy === actorUserId) return;

    const emailBrand = await getLabEmailBrand(visit.organizationId);
    const visitDate = formatVisitDate(visit.scheduledAt, visit.labTimeZone);

    yield {
      recipientUserId: visit.requestSubmittedBy,
      organizationId: visit.organizationId,
      type: "VISIT_CONFIRMED",
      priority: "HIGH",
      content: {
        key: "portal.visit.confirmed",
        labName: visit.labName,
        scheduledAt: visit.scheduledAt?.toISOString() ?? null,
        technicianName: visit.technicianName,
      },
      relatedEntity: {
        entityType: "visit",
        entityId: visitId,
      },
      actionUrl: visit.sourceRequestId
        ? `/portal/requests/${visit.sourceRequestId}`
        : "/portal/requests",
      emailBrand,
      emailContext: {
        type: "visit",
        data: {
          customerName: visit.customerName,
          scheduledDate: visitDate,
          technicianName: visit.technicianName ?? undefined,
          addressText: formatVisitAddressText(visit.address),
          labName: visit.labName,
        },
      },
    };
  },

  async *VISIT_RESCHEDULED({ visitId, actorUserId }) {
    const visit = await getVisitDetails(visitId);
    if (!visit) return;

    const visitDate = formatVisitDate(visit.scheduledAt, visit.labTimeZone);

    if (visit.technicianId && visit.technicianId !== actorUserId) {
      yield {
        recipientUserId: visit.technicianId,
        organizationId: visit.organizationId,
        type: "VISIT_RESCHEDULED",
        priority: "MEDIUM",
        content: {
          key: "visit.rescheduled",
          customerName: visit.customerName,
          scheduledAt: visit.scheduledAt?.toISOString() ?? null,
        },
        relatedEntity: { entityType: "visit", entityId: visitId },
        actionUrl: "/dashboard/visits",
      };
    }

    if (
      visit.requestSubmittedBy &&
      visit.requestFromPortal &&
      visit.requestSubmittedBy !== actorUserId
    ) {
      yield {
        recipientUserId: visit.requestSubmittedBy,
        organizationId: visit.organizationId,
        type: "VISIT_RESCHEDULED",
        priority: "HIGH",
        content: {
          key: "portal.visit.rescheduled",
          labName: visit.labName,
          scheduledAt: visit.scheduledAt?.toISOString() ?? null,
        },
        relatedEntity: { entityType: "visit", entityId: visitId },
        actionUrl: visit.sourceRequestId
          ? `/portal/requests/${visit.sourceRequestId}`
          : "/portal/requests",
        emailBrand: await getLabEmailBrand(visit.organizationId),
        emailContext: {
          type: "visit",
          data: {
            customerName: visit.customerName,
            scheduledDate: visitDate,
            technicianName: visit.technicianName ?? undefined,
            addressText: formatVisitAddressText(visit.address),
            labName: visit.labName,
          },
        },
      };
    }
  },

  async *VISIT_CANCELLED({ visitId, actorUserId, reason }) {
    const visit = await getVisitDetails(visitId);
    if (!visit) return;

    const cancelReason = reason?.trim() || null;

    if (visit.technicianId && visit.technicianId !== actorUserId) {
      yield {
        recipientUserId: visit.technicianId,
        organizationId: visit.organizationId,
        type: "VISIT_CANCELLED",
        priority: "MEDIUM",
        content: {
          key: "visit.cancelled",
          customerName: visit.customerName,
          reason: cancelReason,
        },
        relatedEntity: { entityType: "visit", entityId: visitId },
        actionUrl: "/dashboard/visits",
      };
    }

    if (
      visit.requestSubmittedBy &&
      visit.requestFromPortal &&
      visit.requestSubmittedBy !== actorUserId
    ) {
      yield {
        recipientUserId: visit.requestSubmittedBy,
        organizationId: visit.organizationId,
        type: "VISIT_CANCELLED",
        priority: "HIGH",
        content: {
          key: "portal.visit.cancelled",
          labName: visit.labName,
          reason: cancelReason,
        },
        relatedEntity: { entityType: "visit", entityId: visitId },
        actionUrl: visit.sourceRequestId
          ? `/portal/requests/${visit.sourceRequestId}`
          : "/portal/requests",
        emailBrand: await getLabEmailBrand(visit.organizationId),
        emailContext: {
          type: "visit",
          data: {
            customerName: visit.customerName,
            scheduledDate: formatVisitDate(
              visit.scheduledAt,
              visit.labTimeZone,
            ),
            technicianName: visit.technicianName ?? undefined,
            addressText: formatVisitAddressText(visit.address),
            labName: visit.labName,
            reason: reason?.trim() || undefined,
          },
        },
      };
    }
  },

  async *VISIT_REMINDER({ visitId }) {
    const visit = await getVisitDetails(visitId);
    if (!visit) return;

    const visitDate = formatVisitDate(visit.scheduledAt, visit.labTimeZone);

    if (visit.technicianId) {
      yield {
        recipientUserId: visit.technicianId,
        organizationId: visit.organizationId,
        type: "VISIT_REMINDER",
        priority: "MEDIUM",
        content: {
          key: "visit.reminder",
          customerName: visit.customerName,
          scheduledAt: visit.scheduledAt?.toISOString() ?? null,
        },
        relatedEntity: { entityType: "visit", entityId: visitId },
        actionUrl: "/dashboard/visits",
      };
    }

    if (visit.requestSubmittedBy && visit.requestFromPortal) {
      yield {
        recipientUserId: visit.requestSubmittedBy,
        organizationId: visit.organizationId,
        type: "VISIT_REMINDER",
        priority: "MEDIUM",
        content: {
          key: "portal.visit.reminder",
          labName: visit.labName,
          scheduledAt: visit.scheduledAt?.toISOString() ?? null,
        },
        relatedEntity: { entityType: "visit", entityId: visitId },
        actionUrl: visit.sourceRequestId
          ? `/portal/requests/${visit.sourceRequestId}`
          : "/portal/requests",
        emailBrand: await getLabEmailBrand(visit.organizationId),
        emailContext: {
          type: "visit",
          data: {
            customerName: visit.customerName,
            scheduledDate: visitDate,
            technicianName: visit.technicianName ?? undefined,
            addressText: formatVisitAddressText(visit.address),
            labName: visit.labName,
          },
        },
      };
    }
  },

  async *VISIT_CUSTOMER_CONFIRMED({ visitId, actorUserId }) {
    const visit = await getVisitDetails(visitId);
    if (!visit) return;

    const recipients = await getRecipientsByRole(
      visit.organizationId,
      VISIT_LAB_STAFF_ROLES,
    );

    for (const recipientId of recipients) {
      if (recipientId === actorUserId) continue;
      yield {
        recipientUserId: recipientId,
        organizationId: visit.organizationId,
        type: "VISIT_CUSTOMER_CONFIRMED",
        priority: "MEDIUM",
        content: {
          key: "visit.customer_confirmed",
          customerName: visit.customerName,
          scheduledAt: visit.scheduledAt?.toISOString() ?? null,
        },
        relatedEntity: { entityType: "visit", entityId: visitId },
        actionUrl: await recordPath(visit.organizationId, "visits", visitId),
      };
    }
  },

  async *VISIT_RESCHEDULE_REQUESTED({ visitId, actorUserId }) {
    const visit = await getVisitDetails(visitId);
    if (!visit) return;

    const recipients = await getRecipientsByRole(
      visit.organizationId,
      VISIT_LAB_STAFF_ROLES,
    );

    for (const recipientId of recipients) {
      if (recipientId === actorUserId) continue;
      yield {
        recipientUserId: recipientId,
        organizationId: visit.organizationId,
        type: "VISIT_RESCHEDULE_REQUESTED",
        priority: "HIGH",
        content: {
          key: "visit.reschedule_requested",
          customerName: visit.customerName,
          scheduledAt: visit.scheduledAt?.toISOString() ?? null,
        },
        relatedEntity: { entityType: "visit", entityId: visitId },
        actionUrl: await recordPath(visit.organizationId, "visits", visitId),
      };
    }
  },

  async *VISIT_RESCHEDULE_DECLINED({ visitId, actorUserId, reason }) {
    const visit = await getVisitDetails(visitId);
    if (!visit) return;

    const [declined] = await inOrg(visit.organizationId, (o) =>
      o
        .select({
          requestedBy: visitRescheduleRequest.requestedBy,
          customerId: visitRescheduleRequest.customerId,
        })
        .from(visitRescheduleRequest)
        .where(
          and(
            eq(visitRescheduleRequest.visitId, visitId),
            eq(visitRescheduleRequest.status, "DECLINED"),
          ),
        )
        .orderBy(
          desc(visitRescheduleRequest.resolvedAt),
          desc(visitRescheduleRequest.id),
        )
        .limit(1),
    );
    if (!declined || declined.requestedBy === actorUserId) return;

    const visitDate = formatVisitDate(visit.scheduledAt, visit.labTimeZone);

    yield {
      recipientUserId: declined.requestedBy,
      organizationId: visit.organizationId,
      type: "VISIT_RESCHEDULE_DECLINED",
      priority: "HIGH",
      content: {
        key: "portal.visit.reschedule_declined",
        labName: visit.labName,
        scheduledAt: visit.scheduledAt?.toISOString() ?? null,
        reason: reason?.trim() || null,
      },
      relatedEntity: { entityType: "visit", entityId: visitId },
      actionUrl: "/portal/assets?view=calendar",
      emailBrand: await getLabEmailBrand(visit.organizationId),
      emailContext: {
        type: "visit",
        data: {
          customerName: visit.customerName,
          scheduledDate: visitDate,
          technicianName: visit.technicianName ?? undefined,
          addressText: formatVisitAddressText(visit.address),
          labName: visit.labName,
          reason,
        },
      },
    };
  },
} satisfies Partial<NotificationRecipes>;
