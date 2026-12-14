import { portalRequestEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalRequestsApi = createPortalClient(portalRequestEndpoints);
