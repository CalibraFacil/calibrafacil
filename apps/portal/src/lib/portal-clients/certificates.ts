import { portalCertificateEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalCertificatesApi = createPortalClient(
  portalCertificateEndpoints,
);
