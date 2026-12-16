import {
  customer,
  calibrationRequest,
  calibrationRequestItem,
  organization,
} from "@calibra-facil/db/schema";
import { eq, and } from "drizzle-orm";
import { formatCalendarDate } from "@calibra-facil/shared/format";
import { inOrg, findCalibrationRequestLaboratory } from "../lab-scope";
import { getLabEmailBrand, getRecipientsByRole } from "../delivery";
import { findUserName } from "./lookups";
import type { CalibrationRequestEmailContext } from "../delivery";
import { recordPath } from "./record-paths";
import type { NotificationRecipes } from "./types";

async function getCalibrationRequestDetails(requestId: number): Promise<{
  id: number;
  organizationId: string;
  submittedBy: string;
  loggedByLab: boolean;
  customerName: string;
  labName: string;
  labTimeZone: string;
  itemCount: number;
  requestedDueDate: Date | null;
} | null> {
  const laboratoryId = await findCalibrationRequestLaboratory(requestId);
  if (!laboratoryId) return null;

  return inOrg(laboratoryId, async (o) => {
    const [request] = await o
      .select({
        id: calibrationRequest.id,
        organizationId: calibrationRequest.organizationId,
        submittedBy: calibrationRequest.submittedBy,
        channel: calibrationRequest.channel,
        requestedDueDate: calibrationRequest.requestedDueDate,
        customerName: customer.name,
        labName: organization.name,
        labTimeZone: organization.timeZone,
      })
      .from(calibrationRequest)
      .innerJoin(customer, eq(calibrationRequest.customerId, customer.id))
      .innerJoin(
        organization,
        eq(calibrationRequest.organizationId, organization.id),
      )
      .where(eq(calibrationRequest.id, requestId))
      .limit(1);

    if (!request) return null;

    const items = await o
      .select({ id: calibrationRequestItem.id })
      .from(calibrationRequestItem)
      .where(
        and(
          eq(calibrationRequestItem.requestId, requestId),
          eq(calibrationRequestItem.organizationId, request.organizationId),
        ),
      );

    const { channel, ...rest } = request;
    return {
      ...rest,
      loggedByLab: channel === "phone" || channel === "email",
      itemCount: items.length,
    };
  });
}

function createCalibrationRequestEmailContext(
  details: NonNullable<
    Awaited<ReturnType<typeof getCalibrationRequestDetails>>
  >,
  extras: {
    actorName?: string;
    reason?: string;
    jobCodes?: string[];
  } = {},
): CalibrationRequestEmailContext {
  return {
    requestId: details.id,
    customerName: details.customerName,
    labName: details.labName,
    itemCount: details.itemCount,
    requestedDueDate: details.requestedDueDate
      ? formatCalendarDate(details.requestedDueDate, "date", {
          timeZone: details.labTimeZone,
        })
      : undefined,
    ...extras,
  };
}

export const calibrationRequestRecipes = {
  async *CALIBRATION_REQUEST_SUBMITTED({ requestId }) {
    const details = await getCalibrationRequestDetails(requestId);
    if (!details) return;

    const recipients = await getRecipientsByRole(details.organizationId, [
      "owner",
      "admin",
      "operator",
    ]);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId: details.organizationId,
        type: "CALIBRATION_REQUEST_SUBMITTED",
        priority: "HIGH",
        content: {
          key: "request.submitted",
          customerName: details.customerName,
          requestId,
          itemCount: details.itemCount,
        },
        relatedEntity: {
          entityType: "request",
          entityId: requestId,
        },
        actionUrl: await recordPath(
          details.organizationId,
          "requests",
          requestId,
        ),
        emailContext: {
          type: "calibrationRequest",
          data: createCalibrationRequestEmailContext(details),
        },
      };
    }
  },

  async *CALIBRATION_REQUEST_UNDER_REVIEW({ requestId, actorUserId }) {
    const details = await getCalibrationRequestDetails(requestId);
    if (!details || details.loggedByLab || details.submittedBy === actorUserId)
      return;

    const actorName = (await findUserName(actorUserId)) ?? "Um usuário";
    const emailBrand = await getLabEmailBrand(details.organizationId);

    yield {
      recipientUserId: details.submittedBy,
      organizationId: details.organizationId,
      type: "CALIBRATION_REQUEST_UNDER_REVIEW",
      priority: "MEDIUM",
      content: {
        key: "portal.request.under_review",
        labName: details.labName,
        requestId,
      },
      relatedEntity: {
        entityType: "request",
        entityId: requestId,
      },
      actionUrl: `/portal/requests/${requestId}`,
      emailContext: {
        type: "calibrationRequest",
        data: createCalibrationRequestEmailContext(details, { actorName }),
      },
      emailBrand,
    };
  },

  async *CALIBRATION_REQUEST_APPROVED({ requestId, actorUserId }) {
    const details = await getCalibrationRequestDetails(requestId);
    if (!details || details.loggedByLab || details.submittedBy === actorUserId)
      return;

    const actorName = (await findUserName(actorUserId)) ?? "Um usuário";
    const emailBrand = await getLabEmailBrand(details.organizationId);

    yield {
      recipientUserId: details.submittedBy,
      organizationId: details.organizationId,
      type: "CALIBRATION_REQUEST_APPROVED",
      priority: "HIGH",
      content: {
        key: "portal.request.approved",
        labName: details.labName,
        requestId,
      },
      relatedEntity: {
        entityType: "request",
        entityId: requestId,
      },
      actionUrl: `/portal/requests/${requestId}`,
      emailContext: {
        type: "calibrationRequest",
        data: createCalibrationRequestEmailContext(details, { actorName }),
      },
      emailBrand,
    };
  },

  async *CALIBRATION_REQUEST_REJECTED({ requestId, actorUserId, reason }) {
    const details = await getCalibrationRequestDetails(requestId);
    if (!details || details.loggedByLab || details.submittedBy === actorUserId)
      return;

    const actorName = (await findUserName(actorUserId)) ?? "Um usuário";
    const emailBrand = await getLabEmailBrand(details.organizationId);

    yield {
      recipientUserId: details.submittedBy,
      organizationId: details.organizationId,
      type: "CALIBRATION_REQUEST_REJECTED",
      priority: "HIGH",
      content: {
        key: "portal.request.rejected",
        labName: details.labName,
        requestId,
        reason,
      },
      relatedEntity: {
        entityType: "request",
        entityId: requestId,
      },
      actionUrl: `/portal/requests/${requestId}`,
      emailContext: {
        type: "calibrationRequest",
        data: createCalibrationRequestEmailContext(details, {
          actorName,
          reason,
        }),
      },
      emailBrand,
    };
  },

  async *CALIBRATION_REQUEST_CONVERTED({ requestId, actorUserId, jobCodes }) {
    const details = await getCalibrationRequestDetails(requestId);
    if (!details || details.loggedByLab || details.submittedBy === actorUserId)
      return;

    const actorName = (await findUserName(actorUserId)) ?? "Um usuário";
    const emailBrand = await getLabEmailBrand(details.organizationId);

    yield {
      recipientUserId: details.submittedBy,
      organizationId: details.organizationId,
      type: "CALIBRATION_REQUEST_CONVERTED",
      priority: "HIGH",
      content: {
        key: "portal.request.converted",
        labName: details.labName,
        requestId,
        jobCount: jobCodes.length,
      },
      relatedEntity: {
        entityType: "request",
        entityId: requestId,
      },
      actionUrl: `/portal/requests/${requestId}`,
      emailContext: {
        type: "calibrationRequest",
        data: createCalibrationRequestEmailContext(details, {
          actorName,
          jobCodes,
        }),
      },
      emailBrand,
    };
  },
} satisfies Partial<NotificationRecipes>;
