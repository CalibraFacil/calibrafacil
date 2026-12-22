import { notificationJob } from "@calibra-facil/schemas";
import { describe, expect, it } from "vitest";

import { inboxEvent, inboxState } from "./inbox-plan";

const WORK = {
  inReview: new Set([63]),
  rejected: new Set([64]),
  organizationId: "demo-lab",
};

const NOW = new Date("2026-12-16T14:30:00.000Z");
const HOUR_MS = 3_600_000;

describe("inboxEvent", () => {
  it("keeps a submission only while the calibration still waits for review", () => {
    expect(
      inboxEvent(
        notificationJob("JOB_SUBMITTED_FOR_REVIEW", {
          jobId: 63,
          submittedByUserId: "demo-technician",
        }),
        WORK,
      ),
    ).toEqual({ kind: "job-submitted", jobId: 63 });
    expect(
      inboxEvent(
        notificationJob("JOB_SUBMITTED_FOR_REVIEW", {
          jobId: 12,
          submittedByUserId: "demo-technician",
        }),
        WORK,
      ),
    ).toBeNull();
  });

  it("keeps the rejection of a calibration that ends rejected", () => {
    expect(
      inboxEvent(
        notificationJob("JOB_REJECTED", {
          jobId: 64,
          rejectedByUserId: "demo-reviewer",
          reason: "Pontos insuficientes.",
        }),
        WORK,
      ),
    ).toEqual({ kind: "job-rejected", jobId: 64 });
  });

  it("keeps the laboratory's new nonconformities and customer requests", () => {
    expect(
      inboxEvent(
        notificationJob("NC_CREATED", {
          ncId: 1,
          ncNumber: "NC-2026-0001",
          ncType: "work",
          description: "Desvio no procedimento",
          organizationId: "demo-lab",
          createdByUserId: "demo-technician",
        }),
        WORK,
      ),
    ).toEqual({ kind: "nc", ncId: 1 });
    expect(
      inboxEvent(
        notificationJob("CALIBRATION_REQUEST_SUBMITTED", { requestId: 4 }),
        WORK,
      ),
    ).toEqual({ kind: "request", requestId: 4 });
  });

  it("leaves another laboratory's nonconformity and routine events out", () => {
    expect(
      inboxEvent(
        notificationJob("NC_CREATED", {
          ncId: 9,
          ncNumber: "NC-2026-0001",
          ncType: "work",
          description: "Desvio no procedimento",
          organizationId: "demo-lab-de",
          createdByUserId: "demo-de-technician",
        }),
        WORK,
      ),
    ).toBeNull();
    expect(
      inboxEvent(
        notificationJob("JOB_ASSIGNED", {
          jobId: 63,
          technicianId: "demo-technician",
          assignedByUserId: "demo-owner",
        }),
        WORK,
      ),
    ).toBeNull();
  });
});

describe("inboxState", () => {
  it("shows what happened in the last 30 days and marks what is older than two days as read", () => {
    expect(inboxState(new Date(NOW.getTime() - 5 * HOUR_MS), NOW)).toEqual({
      show: true,
      read: false,
    });
    expect(inboxState(new Date(NOW.getTime() - 72 * HOUR_MS), NOW)).toEqual({
      show: true,
      read: true,
    });
    expect(
      inboxState(new Date(NOW.getTime() - 31 * 24 * HOUR_MS), NOW),
    ).toEqual({ show: false, read: true });
  });
});
