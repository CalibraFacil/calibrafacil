import { portalDashboardEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalDashboardApi = createPortalClient(portalDashboardEndpoints);
