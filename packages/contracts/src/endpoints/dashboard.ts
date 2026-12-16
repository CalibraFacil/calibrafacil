import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  JobStatusSchema,
  ListCalibrationRequestsQuerySchema,
  ListCorrectiveActionsQuerySchema,
  ListJobsQuerySchema,
  ListMethodsQuerySchema,
  ListNonConformancesQuerySchema,
} from "@calibra-facil/schemas";
import { ListServiceOrdersQuerySchema } from "@calibra-facil/schemas/service-orders";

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

export const navCountRequestSchema = z.discriminatedUnion("list", [
  ListJobsQuerySchema.pick({
    query: true,
    status: true,
    dueSoon: true,
    overdue: true,
  }).extend({ list: z.literal("jobs"), mine: z.boolean().optional() }),
  ListServiceOrdersQuerySchema.pick({ query: true, status: true }).extend({
    list: z.literal("serviceOrders"),
    mine: z.boolean().optional(),
  }),
  ListCalibrationRequestsQuerySchema.pick({ query: true, status: true }).extend(
    { list: z.literal("requests") },
  ),
  ListNonConformancesQuerySchema.pick({
    query: true,
    status: true,
    type: true,
  }).extend({ list: z.literal("nonConformances") }),
  ListCorrectiveActionsQuerySchema.pick({
    query: true,
    status: true,
    severity: true,
    category: true,
    overdue: true,
  }).extend({ list: z.literal("capas") }),
  ListMethodsQuerySchema.pick({ query: true, status: true }).extend({
    list: z.literal("methods"),
  }),
]);
export type NavCountRequest = z.input<typeof navCountRequestSchema>;

export const navCountsQuerySchema = z.object({
  lists: z.array(navCountRequestSchema).max(40),
});

export const navStatsSchema = dashboardStatsSchema.pick({
  overdueJobs: true,
  expiringStandards: true,
  capasOverdue: true,
  ptPlanOverdue: true,
  competencesPendingEvaluation: true,
  statusBreakdown: true,
});
export type NavStats = z.infer<typeof navStatsSchema>;

export const navCountsSchema = z.object({
  lists: z.array(z.number().nullable()),
  stats: navStatsSchema.nullable(),
});
export type NavCounts = z.infer<typeof navCountsSchema>;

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
  getNavCounts: endpoint({
    method: "post",
    path: "/api/dashboard/nav-counts",
    body: navCountsQuerySchema,
    response: navCountsSchema,
    failure: uiText("Falha ao carregar os contadores do menu"),
    policy: "cloud-only",
    desktopLabel: "Painel",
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
