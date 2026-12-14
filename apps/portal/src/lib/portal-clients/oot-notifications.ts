import { portalOotNotificationEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalOotNotificationsApi = createPortalClient(
  portalOotNotificationEndpoints,
);
