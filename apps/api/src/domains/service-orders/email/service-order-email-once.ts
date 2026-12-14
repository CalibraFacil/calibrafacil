import { serviceOrderEmailLog } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import type { ServiceOrderCustomerEmailResult } from "@calibra-facil/notifications";
import { orgDb } from "../../../lib/org-db";
import { reportServerError } from "../../../lib/observability";

export interface SendServiceOrderEmailOnceInput {
  organizationId: string;
  serviceOrderId: number;
  eventKey: string;
  dispatch: () => Promise<ServiceOrderCustomerEmailResult>;
}

export type SendServiceOrderEmailOnceOutcome = "sent" | "deduped" | "failed";

export async function sendServiceOrderEmailOnce(
  input: SendServiceOrderEmailOnceInput,
): Promise<SendServiceOrderEmailOnceOutcome> {
  const { organizationId, serviceOrderId, eventKey, dispatch } = input;

  let claimedId: number | undefined;

  try {
    const rows = await orgDb(organizationId).transaction((o) =>
      o
        .insert(serviceOrderEmailLog)
        .values({ organizationId, serviceOrderId, eventKey })
        .onConflictDoNothing()
        .returning(),
    );

    if (rows.length === 0) {
      return "deduped";
    }

    claimedId = rows[0]?.id;
  } catch (error) {
    reportServerError(error, {
      surface: "service-order-email",
      tags: {
        step: "claim-key",
        serviceOrderId: String(serviceOrderId),
        eventKey,
      },
    });
    return "failed";
  }

  let result: ServiceOrderCustomerEmailResult | null = null;
  try {
    result = await dispatch();
  } catch (error) {
    reportServerError(error, {
      surface: "service-order-email",
      tags: {
        step: "dispatch",
        serviceOrderId: String(serviceOrderId),
        eventKey,
      },
    });
  }

  const sent = result?.sent === true;
  if (!sent && claimedId !== undefined) {
    try {
      await orgDb(organizationId).transaction(async (o) => {
        await o
          .delete(serviceOrderEmailLog)
          .where(eq(serviceOrderEmailLog.id, claimedId));
      });
    } catch (deleteError) {
      reportServerError(deleteError, {
        surface: "service-order-email",
        tags: {
          step: "release-key",
          serviceOrderId: String(serviceOrderId),
          eventKey,
          logId: String(claimedId),
        },
      });
    }
    return "failed";
  }
  const recipientEmail =
    result?.sent === true ? result.recipientEmail : undefined;
  if (recipientEmail && claimedId !== undefined) {
    try {
      await orgDb(organizationId).transaction(async (o) => {
        await o
          .update(serviceOrderEmailLog)
          .set({ recipientEmail })
          .where(eq(serviceOrderEmailLog.id, claimedId));
      });
    } catch (updateError) {
      reportServerError(updateError, {
        surface: "service-order-email",
        tags: {
          step: "stamp-recipient",
          serviceOrderId: String(serviceOrderId),
          eventKey,
          logId: String(claimedId),
        },
      });
    }
  }
  return "sent";
}
