import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { EMAIL_DOMAIN_KEY_STATUSES } from "@calibra-facil/schemas/machines";

import { nullableString } from "../common";
import { endpoint, type EndpointGroup } from "./define";

export const CreateEmailDomainSchema = z.object({
  hostname: z.string().trim().min(4).max(253),
  fromLocalPart: z.string().trim().min(1).max(64),
});

const emailDomainKeyStatusSchema = z.enum(EMAIL_DOMAIN_KEY_STATUSES);

const emailDomainRecordSchema = z.object({
  id: z.string(),
  mode: z.enum(["byok", "managed"]),
  hostname: z.string(),
  fromAddress: z.string(),
  status: z.string(),
  verifiedAt: nullableString,
  lastVerifiedAt: nullableString,
  activatedAt: nullableString,
  isActive: z.boolean(),
  keyStatus: emailDomainKeyStatusSchema,
  keyLastError: nullableString,
  apiKeyMasked: z.string(),
  dnsRecords: z.array(z.record(z.string(), z.unknown())),
  createdAt: z.string(),
});

export const emailDomainResponseSchema = z.object({
  domain: emailDomainRecordSchema.nullable(),
  statusSummary: z.object({
    status: z.enum([
      "not_configured",
      "waiting_verification",
      "verified",
      "active",
    ]),
    canActivate: z.boolean(),
    message: z.string(),
    keyHealth: z.object({
      status: emailDomainKeyStatusSchema,
      lastError: nullableString,
    }),
  }),
  replyToEmail: nullableString.optional(),
});
export type EmailDomainResponse = z.infer<typeof emailDomainResponseSchema>;

const DESKTOP_LABEL = "Domínio de e-mail";

export const emailDomainEndpoints = {
  get: endpoint({
    method: "get",
    path: "/api/email-domains",
    response: emailDomainResponseSchema,
    failure: uiText("Falha ao carregar domínio de e-mail"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  create: endpoint({
    method: "post",
    path: "/api/email-domains",
    body: CreateEmailDomainSchema,
    response: emailDomainResponseSchema,
    failure: uiText("Falha ao salvar domínio de e-mail"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  verify: endpoint({
    method: "post",
    path: "/api/email-domains/verify",
    response: emailDomainResponseSchema,
    failure: uiText("Falha ao verificar domínio de e-mail"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  activate: endpoint({
    method: "post",
    path: "/api/email-domains/activate",
    response: emailDomainResponseSchema,
    failure: uiText("Falha ao ativar domínio de e-mail"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  delete: endpoint({
    method: "delete",
    path: "/api/email-domains",
    response: z.object({ success: z.literal(true) }),
    failure: uiText("Falha ao remover domínio de e-mail"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
} as const satisfies EndpointGroup;
