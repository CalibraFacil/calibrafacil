import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { nullableString } from "../common";
import { endpoint, type EndpointGroup } from "./define";

export const CreatePortalDomainSchema = z.object({
  hostname: z.string().trim().min(3).max(255),
});

const portalDomainSchema = z.object({
  id: z.string(),
  hostname: z.string(),
  verifiedAt: nullableString,
  lastVerifiedAt: nullableString,
  activatedAt: nullableString,
  isActive: z.boolean(),
  verification: z.object({
    type: z.literal("TXT"),
    host: z.string(),
    value: z.string(),
  }),
});

export const portalDomainResponseSchema = z.object({
  portalBaseUrl: z.string(),
  domain: portalDomainSchema.nullable(),
  statusSummary: z.object({
    status: z.enum([
      "not_configured",
      "waiting_dns",
      "token_mismatch",
      "ready_to_verify",
      "verified",
      "active",
    ]),
    readiness: z.enum(["not_ready", "ready", "active"]),
    canActivate: z.boolean(),
    message: z.string(),
    diagnostics: z.object({
      host: nullableString,
      expectedValue: nullableString,
      observedValues: z.array(z.string()),
    }),
  }),
});
export type PortalDomainResponse = z.infer<typeof portalDomainResponseSchema>;

const portalDomainActionResponseSchema = z.object({
  domain: portalDomainSchema.nullable(),
});

const DESKTOP_LABEL = "Domínio do portal";

export const portalDomainEndpoints = {
  get: endpoint({
    method: "get",
    path: "/api/portal-domains",
    response: portalDomainResponseSchema,
    failure: uiText("Falha ao carregar domínio do portal"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  create: endpoint({
    method: "post",
    path: "/api/portal-domains",
    body: CreatePortalDomainSchema,
    response: portalDomainActionResponseSchema,
    failure: uiText("Falha ao salvar domínio"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  verify: endpoint({
    method: "post",
    path: "/api/portal-domains/verify",
    response: portalDomainActionResponseSchema,
    failure: uiText("Falha ao verificar domínio"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  activate: endpoint({
    method: "post",
    path: "/api/portal-domains/activate",
    response: portalDomainActionResponseSchema,
    failure: uiText("Falha ao ativar domínio"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  delete: endpoint({
    method: "delete",
    path: "/api/portal-domains",
    response: z.object({ success: z.literal(true) }),
    failure: uiText("Falha ao remover domínio"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
} as const satisfies EndpointGroup;
