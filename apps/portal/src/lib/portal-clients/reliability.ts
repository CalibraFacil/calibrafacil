import { portalReliabilityEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalReliabilityApi = createPortalClient(
  portalReliabilityEndpoints,
);
