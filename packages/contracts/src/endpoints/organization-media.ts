import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, type EndpointGroup } from "./define";

const DESKTOP_LABEL = "Logo da organização";

export const organizationMediaEndpoints = {
  uploadLogo: endpoint({
    method: "post",
    path: "/api/organization-media/logo",
    response: z.object({ logoUrl: z.string() }),
    failure: uiText("Falha ao enviar logo"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
    permission: { organization: ["update"] },
  }),
  deleteLogo: endpoint({
    method: "delete",
    path: "/api/organization-media/logo",
    response: z.object({ logoUrl: z.null() }),
    failure: uiText("Falha ao remover logo"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
    permission: { organization: ["update"] },
  }),
} as const satisfies EndpointGroup;
