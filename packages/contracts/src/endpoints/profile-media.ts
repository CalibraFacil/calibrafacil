import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, type EndpointGroup } from "./define";

const DESKTOP_LABEL = "Avatar";

export const profileMediaEndpoints = {
  uploadAvatar: endpoint({
    method: "post",
    path: "/api/profile-media/avatar",
    response: z.object({ imageUrl: z.string() }),
    failure: uiText("Falha ao enviar avatar"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
  }),
  deleteAvatar: endpoint({
    method: "delete",
    path: "/api/profile-media/avatar",
    response: z.object({ success: z.literal(true) }),
    failure: uiText("Falha ao remover avatar"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
  }),
} as const satisfies EndpointGroup;
