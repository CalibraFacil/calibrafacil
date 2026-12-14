import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { NOTIFICATION_STATUSES } from "./machines/tenancy";
import { PORTAL_NOTIFICATION_TYPES } from "./notification-types";

export const NotificationStatusSchema = z.enum(NOTIFICATION_STATUSES);

export const NotificationPrioritySchema = z.enum(["HIGH", "MEDIUM", "LOW"]);

export const MarkNotificationsReadSchema = z.object({
  notificationIds: z
    .array(z.number())
    .min(1, uiText("Selecione ao menos uma notificação")),
});

export const NotificationChannelPreferenceSchema = z.object({
  inApp: z.boolean().default(true),
  email: z.boolean().default(true),
});

export const DigestFrequencySchema = z.enum(["NONE", "DAILY", "WEEKLY"]);

const PORTAL_NOTIFICATION_TYPE_SET: ReadonlySet<string> = new Set(
  PORTAL_NOTIFICATION_TYPES,
);

export const PortalUpdateNotificationPreferencesSchema = z.object({
  preferences: z
    .record(z.string(), NotificationChannelPreferenceSchema)
    .refine(
      (map) =>
        Object.keys(map).every((key) => PORTAL_NOTIFICATION_TYPE_SET.has(key)),
      { message: uiText("Tipo de notificação não permitido") },
    )
    .optional(),
  emailEnabled: z.boolean().optional(),
  digestFrequency: DigestFrequencySchema.optional(),
});

export const PortalListNotificationsQuerySchema = z.object({
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
  status: NotificationStatusSchema.optional(),
});
