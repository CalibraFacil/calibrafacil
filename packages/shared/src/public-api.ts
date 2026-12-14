export const PUBLIC_API_SCOPES = [
  "customers:read",
  "customers:write",
  "assets:read",
  "assets:write",
  "requests:read",
  "requests:write",
  "jobs:read",
  "jobs:write",
  "services:read",
  "units:read",
  "reports:read",
  "certificates:read",
  "webhooks:manage",
] as const;

export type PublicApiScope = (typeof PUBLIC_API_SCOPES)[number];

const PUBLIC_API_RESOURCE_TYPES = [
  "customer",
  "asset",
  "request",
  "job",
] as const;

export type PublicApiResourceType = (typeof PUBLIC_API_RESOURCE_TYPES)[number];

export const PUBLIC_API_WEBHOOK_EVENTS = [
  "customer.created",
  "customer.updated",
  "customer.deleted",
  "asset.created",
  "asset.updated",
  "asset.deleted",
  "request.created",
  "request.updated",
  "request.submitted",
  "request.canceled",
  "job.created",
  "job.updated",
  "job.results_submitted",
  "job.approved",
  "job.canceled",
  "certificate.available",
] as const;

export type PublicApiWebhookEvent = (typeof PUBLIC_API_WEBHOOK_EVENTS)[number];

export const PUBLIC_API_WEBHOOK_SUBSCRIPTION_STATUSES = [
  "ACTIVE",
  "INACTIVE",
] as const;

export type PublicApiWebhookSubscriptionStatus =
  (typeof PUBLIC_API_WEBHOOK_SUBSCRIPTION_STATUSES)[number];

export const PUBLIC_API_WEBHOOK_DELIVERY_STATUSES = [
  "PENDING",
  "SUCCESS",
  "FAILED",
] as const;

export type PublicApiWebhookDeliveryStatus =
  (typeof PUBLIC_API_WEBHOOK_DELIVERY_STATUSES)[number];

export const PUBLIC_API_WEBHOOK_MAX_ATTEMPTS = 5;

export const PUBLIC_API_WEBHOOK_AUTO_DISABLE_AFTER = 10;

export const PUBLIC_API_WEBHOOK_AUTO_DISABLE_REASON = "consecutive_failures";

export const PUBLIC_API_WEBHOOK_RESPONSE_SNIPPET_BYTES = 512;

export function truncateUtf8Bytes(text: string, maxBytes: number): string {
  let bytes = 0;
  let end = 0;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    const width = code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (bytes + width > maxBytes) break;
    bytes += width;
    end += character.length;
  }
  return text.slice(0, end);
}

export interface PublicApiWebhookAttempt {
  attempt: number;
  at: string;
  durationMs: number;
  status: number | null;
  error: string | null;
}
