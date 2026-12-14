import { createFileRoute } from "@tanstack/react-router";

import { NotificationPreferencesSection } from "@/features/notifications/preferences-section";

export const Route = createFileRoute("/_authenticated/settings/notifications")({
  component: NotificationPreferencesSection,
});
