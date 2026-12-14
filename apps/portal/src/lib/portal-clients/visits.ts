import { portalVisitEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalVisitsApi = createPortalClient(portalVisitEndpoints);
