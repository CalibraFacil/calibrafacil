import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, type EndpointGroup } from "./define";

const ACTIVATION_STEP_IDS = [
  "organizationProfile",
  "methodPublished",
  "referenceStandard",
  "signingCertificate",
  "customer",
  "firstCertificate",
] as const;
export type ActivationStepId = (typeof ACTIVATION_STEP_IDS)[number];

export const activationChecklistResponseSchema = z.object({
  steps: z.array(
    z.object({ id: z.enum(ACTIVATION_STEP_IDS), done: z.boolean() }),
  ),
  complete: z.boolean(),
});
export type ActivationChecklistResponse = z.infer<
  typeof activationChecklistResponseSchema
>;

export const onboardingEndpoints = {
  getChecklist: endpoint({
    method: "get",
    path: "/api/onboarding/checklist",
    response: activationChecklistResponseSchema,
    failure: uiText("Erro ao carregar a configuração inicial"),
    policy: "cloud-only",
    desktopLabel: "Configuração inicial",
  }),
} as const satisfies EndpointGroup;
