import { portalNotificationEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalNotificationsApi = createPortalClient(
  portalNotificationEndpoints,
);
