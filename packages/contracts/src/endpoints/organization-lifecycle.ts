import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { SoftDeleteOrganizationSchema } from "@calibra-facil/schemas";

import { endpoint, type EndpointGroup } from "./define";

export const organizationLifecycleEndpoints = {
  softDelete: endpoint({
    method: "post",
    path: "/api/organization/soft-delete",
    body: SoftDeleteOrganizationSchema,
    response: z.object({ success: z.literal(true), deletedAt: z.string() }),
    failure: uiText("Falha ao excluir a organização"),
    policy: "cloud-only",
    desktopLabel: "Exclusão da organização",
  }),
} as const satisfies EndpointGroup;

export type SoftDeleteOrganizationResponse = z.infer<
  (typeof organizationLifecycleEndpoints)["softDelete"]["response"]
>;
