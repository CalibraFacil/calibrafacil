import { beforeEach, describe, expect, it, vi } from "vitest";
import { notificationJob } from "@calibra-facil/schemas";

const notify = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@calibra-facil/notifications", () => ({ notify }));
vi.mock("@calibra-facil/db", () => ({ db: {} }));

import { processNotification } from "./approval-notifications";

describe("the NOTIFICATION job", () => {
  beforeEach(() => notify.mockClear());

  it("delivers the notification the request staged, with its payload", async () => {
    await processNotification(
      notificationJob("SERVICE_ORDER_QUOTE_REJECTED", {
        serviceOrderId: 3,
        quoteId: 11,
        organizationId: "org-lab",
      }),
    );

    expect(notify).toHaveBeenCalledExactlyOnceWith(
      "SERVICE_ORDER_QUOTE_REJECTED",
      { serviceOrderId: 3, quoteId: 11, organizationId: "org-lab" },
    );
  });

  it("survives the JSON round trip of the database queue, dates included", async () => {
    const queued: unknown = JSON.parse(
      JSON.stringify(
        notificationJob("ACCREDITATION_EXPIRING", {
          organizationId: "org-lab",
          context: {
            daysRemaining: 30,
            validUntil: new Date("2026-07-10T00:00:00.000Z"),
          },
        }),
      ),
    );
    if (
      typeof queued !== "object" ||
      queued === null ||
      !("payload" in queued) ||
      typeof queued.payload !== "object" ||
      queued.payload === null
    ) {
      throw new Error("queued payload lost");
    }

    await processNotification({
      type: "NOTIFICATION",
      notificationType: "ACCREDITATION_EXPIRING",
      payload: { ...queued.payload },
    });

    expect(notify).toHaveBeenCalledExactlyOnceWith("ACCREDITATION_EXPIRING", {
      organizationId: "org-lab",
      context: {
        daysRemaining: 30,
        validUntil: new Date("2026-07-10T00:00:00.000Z"),
      },
    });
  });

  it("a malformed payload fails the job, so the worker retries it, and delivers nothing", async () => {
    await expect(
      processNotification({
        type: "NOTIFICATION",
        notificationType: "JOB_APPROVED",
        payload: { jobId: "7", approvedByUserId: "boss" },
      }),
    ).rejects.toThrow();
    expect(notify).not.toHaveBeenCalled();
  });
});
