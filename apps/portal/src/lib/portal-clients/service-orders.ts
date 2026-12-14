import { portalServiceOrderEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalServiceOrdersApi = createPortalClient(
  portalServiceOrderEndpoints,
);
