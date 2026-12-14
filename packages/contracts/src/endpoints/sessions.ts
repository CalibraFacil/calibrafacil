import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, type EndpointGroup } from "./define";

export const RevokeSessionSchema = z.object({
  sessionId: z.string().trim().min(1, "sessionId is required"),
});

export const sessionEndpoints = {
  revoke: endpoint({
    method: "post",
    path: "/api/sessions/revoke",
    body: RevokeSessionSchema,
    response: z.object({ status: z.literal(true) }),
    failure: uiText("Falha ao encerrar sessao"),
    policy: "cloud-only",
    desktopLabel: "Gerenciamento de sessoes",
  }),
} as const satisfies EndpointGroup;
