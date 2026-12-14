import { portalShellEndpoints } from "@calibra-facil/contracts/portal-shell";

import { createPortalClient } from "../portal-api";

export const portalShellApi = createPortalClient(portalShellEndpoints);
