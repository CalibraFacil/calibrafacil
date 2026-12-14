import { describe, expect, it } from "vitest";

import { dashboardEndpoints } from "./dashboard";
import {
  buildDashboardJob,
  buildDashboardRequestProgress,
  buildDashboardRequestProgressData,
  buildDashboardStats,
  buildDashboardWorkload,
  buildDashboardWorkloadTechnician,
} from "./dashboard.fixtures";

describe("dashboard endpoint fixtures", () => {
  it("are valid against the response schema of the endpoint", () => {
    const stats = buildDashboardStats({
      recentJobs: [buildDashboardJob()],
      reviewQueue: [buildDashboardJob({ id: 2, status: "REVIEW" })],
      statusBreakdown: [{ status: "REVIEW", count: 1 }],
    });

    expect(dashboardEndpoints.getStats.response.safeParse(stats).success).toBe(
      true,
    );
  });

  it("cover the workload and the request progress reads", () => {
    const workload = buildDashboardWorkload({
      technicians: [
        buildDashboardWorkloadTechnician({ open: 3, overdue: 1 }),
        buildDashboardWorkloadTechnician({
          technicianId: null,
          technicianName: null,
        }),
      ],
    });
    expect(workload.days).toHaveLength(8);
    expect(workload.days[7]?.date).toBe("2026-02-17");
    expect(
      dashboardEndpoints.getWorkload.response.safeParse(workload).success,
    ).toBe(true);

    const progress = buildDashboardRequestProgressData({
      total: 1,
      requests: [buildDashboardRequestProgress()],
    });
    expect(
      dashboardEndpoints.getRequestProgress.response.safeParse(progress)
        .success,
    ).toBe(true);
  });
});
