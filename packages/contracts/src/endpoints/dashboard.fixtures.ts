import { fixturePublicId } from "../public-id.fixtures";
import type {
  DashboardJob,
  DashboardRequestProgress,
  DashboardRequestProgressData,
  DashboardStats,
  DashboardWorkload,
  DashboardWorkloadTechnician,
} from "./dashboard";

export function buildDashboardJob(
  overrides: Partial<DashboardJob> = {},
): DashboardJob {
  return {
    id: 1,
    jobId: "CAL-0001",
    customerName: "Metalúrgica Alfa Ltda",
    assetName: "Paquímetro 150 mm",
    serviceName: "Calibração dimensional",
    technicianName: "Ana Souza",
    status: "IN_PROGRESS",
    dueDate: "2026-02-10T00:00:00.000Z",
    isOverdue: false,
    createdAt: "2026-01-10T12:00:00.000Z",
    ...overrides,
  };
}

export function buildDashboardStats(
  overrides: Partial<DashboardStats> = {},
): DashboardStats {
  return {
    pendingCalibrations: 0,
    approvedThisMonth: 0,
    rejectedThisMonth: 0,
    approvalRate: 100,
    expiringStandards: 0,
    overdueJobs: 0,
    dueToday: 0,
    dueNextSevenDays: 0,
    statusBreakdown: [],
    reviewQueue: [],
    standardsWatchlist: [],
    calibrationTrend: [],
    recentJobs: [],
    openNonConformances: 0,
    nonConformancesAwaitingDisposition: 0,
    capasOpen: 0,
    capasOverdue: 0,
    pendingCalibrationRequests: 0,
    serviceOrdersInProgress: 0,
    competencesExpiring: 0,
    competencesPendingEvaluation: 0,
    ptPlanOverdue: 0,
    ptRoundsPending: 0,
    spcChartsWithSignals: 0,
    dueSoonJobs: [],
    ...overrides,
  };
}

export function buildDashboardWorkloadTechnician(
  overrides: Partial<DashboardWorkloadTechnician> = {},
): DashboardWorkloadTechnician {
  return {
    technicianId: "user-ana",
    technicianName: "Ana Souza",
    open: 0,
    overdue: 0,
    dueSoon: 0,
    approvedRecent: 0,
    ...overrides,
  };
}

export function buildDashboardWorkload(
  overrides: Partial<DashboardWorkload> = {},
): DashboardWorkload {
  const today = overrides.today ?? "2026-02-10";
  const start = Date.parse(`${today}T00:00:00.000Z`);
  return {
    today,
    windowDays: 8,
    overdue: 0,
    dueSoon: 0,
    days: Array.from({ length: 8 }, (_, index) => ({
      date: new Date(start + index * 86_400_000).toISOString().slice(0, 10),
      count: 0,
    })),
    approvedRecent: 0,
    technicians: [],
    ...overrides,
  };
}

export function buildDashboardRequestProgress(
  overrides: Partial<DashboardRequestProgress> = {},
): DashboardRequestProgress {
  return {
    id: overrides.id ?? 1,
    publicId: fixturePublicId(overrides.id ?? 1),
    customerName: "Metalúrgica Alfa Ltda",
    requestedDueDate: null,
    convertedAt: "2026-02-01T12:00:00.000Z",
    total: 4,
    done: 1,
    inReview: 1,
    overdue: 0,
    nextDueDate: "2026-02-14",
    lastActivityAt: "2026-02-09T15:00:00.000Z",
    ...overrides,
  };
}

export function buildDashboardRequestProgressData(
  overrides: Partial<DashboardRequestProgressData> = {},
): DashboardRequestProgressData {
  return {
    today: "2026-02-10",
    total: 0,
    requests: [],
    ...overrides,
  };
}
