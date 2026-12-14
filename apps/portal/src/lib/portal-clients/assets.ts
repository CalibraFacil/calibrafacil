import { portalAssetEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalAssetsApi = createPortalClient(portalAssetEndpoints);
