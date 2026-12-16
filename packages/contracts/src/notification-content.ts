import {
  AUDIT_CHAIN_BREAK_KINDS,
  SIGNING_LAPSE_KINDS,
} from "@calibra-facil/schemas/notification-payloads";
import { z } from "zod";

const calendarDate = z.iso.date();
const instant = z.iso.datetime({ offset: true });
const personName = z.string().nullable();
const count = z.number().int();

function message<K extends string, S extends z.ZodRawShape>(key: K, shape: S) {
  return z.object({ key: z.literal(key), ...shape });
}

export const NC_KINDS = [
  "work",
  "equipment",
  "documentation",
  "out_of_tolerance",
] as const;

export const labNotificationContentSchema = z.discriminatedUnion("key", [
  message("request.submitted", {
    customerName: z.string(),
    requestId: z.number(),
    itemCount: count,
  }),
  message("job.submitted_for_review", {
    actorName: personName,
    jobCode: z.string(),
  }),
  message("job.approved", { actorName: personName, jobCode: z.string() }),
  message("job.certificate_issued", { jobCode: z.string() }),
  message("job.rejected", {
    actorName: personName,
    jobCode: z.string(),
    reason: z.string(),
  }),
  message("job.assigned", { actorName: personName, jobCode: z.string() }),
  message("job.assigned_self", { jobCode: z.string() }),
  message("job.overdue", {
    jobCode: z.string(),
    daysOverdue: count,
    dueDate: calendarDate,
  }),
  message("job.signing_certificate_lapsed", {
    jobCode: z.string(),
    lapse: z.enum(SIGNING_LAPSE_KINDS),
    expiredOn: calendarDate.nullable(),
    icpBrasil: z.boolean(),
  }),
  message("certificate.amended", {
    originalJobCode: z.string(),
    amendedJobCode: z.string(),
    reason: z.string().nullable(),
  }),
  message("asset.recalibration_due", {
    assetIdentifier: z.string(),
    daysRemaining: count,
    dueDate: calendarDate,
  }),
  message("asset.legal_verification_due", {
    assetIdentifier: z.string(),
    daysRemaining: count,
    dueDate: calendarDate,
    operationalizedByDelegate: z.boolean(),
    regulationReference: z.string().nullable(),
  }),
  message("standard.expiring", {
    standardIdentifier: z.string(),
    daysRemaining: count,
    dueDate: calendarDate,
  }),
  message("standard.expired", {
    standardIdentifier: z.string(),
    dueDate: calendarDate,
  }),
  message("proficiency.due", {
    scopePart: z.string(),
    daysRemaining: count,
    dueDate: calendarDate,
  }),
  message("proficiency.overdue", {
    scopePart: z.string(),
    dueDate: calendarDate,
  }),
  message("signing_certificate.expiring", {
    certificateName: z.string(),
    serialNumber: z.string(),
    unitName: z.string(),
    daysRemaining: count,
    validUntil: calendarDate,
  }),
  message("audit_chain.broken", {
    table: z.string(),
    kind: z.enum(AUDIT_CHAIN_BREAK_KINDS),
    chainSeq: z.number().nullable(),
    rowId: z.number().nullable(),
  }),
  message("accreditation.expiring", {
    bodyName: z.string().nullable(),
    usesSeal: z.boolean(),
    daysRemaining: count,
    validUntil: calendarDate,
  }),
  message("accredited_scope_line.expiring", {
    quantityKind: z.string(),
    rangeMin: z.number(),
    rangeMax: z.number(),
    rangeUnit: z.string(),
    description: z.string().nullable(),
    unitName: z.string(),
    daysRemaining: count,
    validUntil: calendarDate,
  }),
  message("competence.expiring", {
    technicianName: personName,
    scope: z.string(),
    daysRemaining: count,
    dueDate: calendarDate,
  }),
  message("competence.expired", {
    technicianName: personName,
    scope: z.string(),
  }),
  message("competence.requested", {
    actorName: personName,
    technicianName: personName,
    scope: z.string(),
  }),
  message("competence.approved", {
    actorName: personName,
    scope: z.string(),
  }),
  message("nc.created", {
    actorName: personName,
    ncNumber: z.string(),
    ncKind: z.enum(NC_KINDS),
  }),
  message("nc.oot_acknowledged", {
    ncNumber: z.string(),
    notificationId: z.number(),
  }),
  message("nc.escalated_to_capa", {
    actorName: personName,
    ncNumber: z.string(),
    capaNumber: z.string(),
  }),
  message("service_order.quote_approved", {
    customerName: z.string(),
    serviceOrderNumber: z.string(),
    totalCents: z.number().int(),
    currency: z.string(),
  }),
  message("service_order.quote_rejected", {
    customerName: z.string(),
    serviceOrderNumber: z.string(),
    reason: z.string().nullable(),
  }),
  message("visit.scheduled", {
    actorName: personName,
    customerName: z.string(),
    scheduledAt: instant.nullable(),
  }),
  message("visit.scheduled_self", {
    customerName: z.string(),
    scheduledAt: instant.nullable(),
  }),
  message("visit.rescheduled", {
    customerName: z.string(),
    scheduledAt: instant.nullable(),
  }),
  message("visit.cancelled", {
    customerName: z.string(),
    reason: z.string().nullable(),
  }),
  message("visit.reminder", {
    customerName: z.string(),
    scheduledAt: instant.nullable(),
  }),
  message("visit.customer_confirmed", {
    customerName: z.string(),
    scheduledAt: instant.nullable(),
  }),
  message("visit.reschedule_requested", {
    customerName: z.string(),
    scheduledAt: instant.nullable(),
  }),
]);
export type LabNotificationContent = z.infer<
  typeof labNotificationContentSchema
>;

export const portalNotificationContentSchema = z.discriminatedUnion("key", [
  message("portal.request.under_review", {
    labName: z.string(),
    requestId: z.number(),
  }),
  message("portal.request.approved", {
    labName: z.string(),
    requestId: z.number(),
  }),
  message("portal.request.rejected", {
    labName: z.string(),
    requestId: z.number(),
    reason: z.string(),
  }),
  message("portal.request.converted", {
    labName: z.string(),
    requestId: z.number(),
    jobCount: count,
  }),
  message("portal.certificate.ready", { jobCode: z.string() }),
  message("portal.asset.out_of_tolerance", {
    assetTag: z.string(),
    jobCode: z.string(),
  }),
  message("portal.audit_pack.ready", {
    dateFrom: calendarDate,
    dateTo: calendarDate,
  }),
  message("portal.certificate.amended", {
    originalJobCode: z.string(),
    amendedJobCode: z.string(),
    reason: z.string().nullable(),
  }),
  message("portal.visit.confirmed", {
    labName: z.string(),
    scheduledAt: instant.nullable(),
    technicianName: personName,
  }),
  message("portal.visit.rescheduled", {
    labName: z.string(),
    scheduledAt: instant.nullable(),
  }),
  message("portal.visit.cancelled", {
    labName: z.string(),
    reason: z.string().nullable(),
  }),
  message("portal.visit.reminder", {
    labName: z.string(),
    scheduledAt: instant.nullable(),
  }),
  message("portal.visit.reschedule_declined", {
    labName: z.string(),
    scheduledAt: instant.nullable(),
    reason: z.string().nullable(),
  }),
]);
export type PortalNotificationContent = z.infer<
  typeof portalNotificationContentSchema
>;

export type NotificationContent =
  | LabNotificationContent
  | PortalNotificationContent;
export type NotificationContentKey = NotificationContent["key"];

const PORTAL_PREFIX = "portal.";

export function isPortalNotificationContent(
  content: NotificationContent,
): content is PortalNotificationContent {
  return content.key.startsWith(PORTAL_PREFIX);
}

export function isLabNotificationContent(
  content: NotificationContent,
): content is LabNotificationContent {
  return !content.key.startsWith(PORTAL_PREFIX);
}
