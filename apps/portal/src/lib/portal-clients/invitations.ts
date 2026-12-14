import { portalInvitationEndpoints } from "@calibra-facil/contracts/portal-client";

import { createPortalClient } from "../portal-api";

export const portalInvitationsApi = createPortalClient(
  portalInvitationEndpoints,
);
