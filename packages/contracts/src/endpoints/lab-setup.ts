import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, type EndpointGroup } from "./define";

const LAB_SETUP_STATUSES = [
  "ready",
  "invalid",
  "expired",
  "consumed",
  "superseded",
  "user_invalid",
  "email_mismatch",
  "organization_invalid",
  "membership_missing",
  "invitation_invalid",
] as const;

export const labSetupMetadataSchema = z.object({
  status: z.enum(LAB_SETUP_STATUSES),
  email: z.string().optional(),
  organizationName: z.string().optional(),
  organizationSlug: z.string().optional(),
  expiresAt: z.string().optional(),
  passkeyPreferred: z.literal(true),
  passkeyEnrollmentOpen: z.boolean().optional(),
  fallbackMethods: z.array(z.enum(["magic_link", "email_otp"])),
});
export type LabSetupMetadata = z.infer<typeof labSetupMetadataSchema>;

const DESKTOP_LABEL = "Configuração de acesso";

export const labSetupEndpoints = {
  get: endpoint({
    method: "get",
    path: "/api/lab-setup/:token",
    response: labSetupMetadataSchema,
    failure: uiText("Falha ao carregar configuração de acesso"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  requestMagicLink: endpoint({
    method: "post",
    path: "/api/lab-setup/:token/request-magic-link",
    response: z.object({ magicLinkRequested: z.literal(true) }),
    failure: uiText("Falha ao enviar link mágico"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  requestOtp: endpoint({
    method: "post",
    path: "/api/lab-setup/:token/request-otp",
    response: z.object({ otpRequested: z.literal(true) }),
    failure: uiText("Falha ao enviar código"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  complete: endpoint({
    method: "post",
    path: "/api/lab-setup/:token/complete",
    response: z.object({
      claimed: z.literal(true),
      organizationId: z.string(),
      needsOnboarding: z.boolean(),
    }),
    failure: uiText("Falha ao concluir acesso"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
