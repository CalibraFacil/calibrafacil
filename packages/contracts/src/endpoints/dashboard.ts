import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { JobStatusSchema } from "@calibra-facil/schemas";

import { endpoint, type EndpointGroup } from "./define";

const dashboardJobSchema = z.object({
  id: z.number(),
  jobId: z.string(),
  customerName: z.string().nullable(),
  assetName: z.string().nullable(),
  serviceName: z.string().nullable(),
  technicianName: z.string().nullable(),
  status: JobStatusSchema,
  dueDate: z.string().nullable(),
  isOverdue: z.boolean().nullable(),
  createdAt: z.string(),
});
export type DashboardJob = z.infer<typeof dashboardJobSchema>;

export const dashboardStatsSchema = z.object({
  pendingCalibrations: z.number(),
  approvedThisMonth: z.number(),
  rejectedThisMonth: z.number(),
  approvalRate: z.number(),
  expiringStandards: z.number(),
  overdueJobs: z.number(),
  dueToday: z.number(),
  dueNextSevenDays: z.number(),
  statusBreakdown: z.array(
    z.object({ status: JobStatusSchema, count: z.number() }),
  ),
  reviewQueue: z.array(dashboardJobSchema),
  standardsWatchlist: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      serialNumber: z.string(),
      certificateNumber: z.string(),
      nextCalibrationDate: z.string(),
      status: z.string(),
    }),
  ),
  calibrationTrend: z.array(
    z.object({ date: z.string(), approved: z.number(), rejected: z.number() }),
  ),
  recentJobs: z.array(dashboardJobSchema),
  openNonConformances: z.number(),
  nonConformancesAwaitingDisposition: z.number(),
  capasOpen: z.number(),
  capasOverdue: z.number(),
  pendingCalibrationRequests: z.number(),
  serviceOrdersInProgress: z.number(),
  competencesExpiring: z.number(),
  competencesPendingEvaluation: z.number(),
  ptPlanOverdue: z.number(),
  ptRoundsPending: z.number(),
  spcChartsWithSignals: z.number(),
  dueSoonJobs: z.array(dashboardJobSchema),
});
export type DashboardStats = z.infer<typeof dashboardStatsSchema>;

const workloadTechnicianSchema = z.object({
  technicianId: z.string().nullable(),
  technicianName: z.string().nullable(),
  open: z.number(),
  overdue: z.number(),
  dueSoon: z.number(),
  approvedRecent: z.number(),
});
export type DashboardWorkloadTechnician = z.infer<
  typeof workloadTechnicianSchema
>;

export const dashboardWorkloadSchema = z.object({
  today: z.string(),
  windowDays: z.number(),
  overdue: z.number(),
  dueSoon: z.number(),
  days: z.array(z.object({ date: z.string(), count: z.number() })),
  approvedRecent: z.number(),
  technicians: z.array(workloadTechnicianSchema),
});
export type DashboardWorkload = z.infer<typeof dashboardWorkloadSchema>;

const requestProgressItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  customerName: z.string(),
  requestedDueDate: z.string().nullable(),
  convertedAt: z.string().nullable(),
  total: z.number(),
  done: z.number(),
  inReview: z.number(),
  overdue: z.number(),
  nextDueDate: z.string().nullable(),
  lastActivityAt: z.string().nullable(),
});
export type DashboardRequestProgress = z.infer<
  typeof requestProgressItemSchema
>;

export const dashboardRequestProgressSchema = z.object({
  today: z.string(),
  total: z.number(),
  requests: z.array(requestProgressItemSchema),
});
export type DashboardRequestProgressData = z.infer<
  typeof dashboardRequestProgressSchema
>;

export const dashboardEndpoints = {
  getStats: endpoint({
    method: "get",
    path: "/api/dashboard/stats",
    response: dashboardStatsSchema,
    failure: uiText("Falha ao carregar estatísticas"),
    policy: "cloud-only",
    desktopLabel: "Painel",
    permission: { calibration: ["read"] },
  }),
  getWorkload: endpoint({
    method: "get",
    path: "/api/dashboard/workload",
    response: dashboardWorkloadSchema,
    failure: uiText("Falha ao carregar a carga da equipe"),
    policy: "cloud-only",
    desktopLabel: "Painel",
    permission: { calibration: ["read"] },
  }),
  getRequestProgress: endpoint({
    method: "get",
    path: "/api/dashboard/request-progress",
    response: dashboardRequestProgressSchema,
    failure: uiText("Falha ao carregar as solicitações em andamento"),
    policy: "cloud-only",
    desktopLabel: "Painel",
    permission: { request: ["read"] },
  }),
} as const satisfies EndpointGroup;
