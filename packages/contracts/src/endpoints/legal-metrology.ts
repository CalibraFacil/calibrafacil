import { LEGAL_INSTRUMENT_CATEGORIES } from "@calibra-facil/shared/country/legal-metrology-ids";
import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  AssetModelApprovalInputSchema,
  LegalMetrologyAuthorizationInputSchema,
} from "@calibra-facil/schemas";

import { nullableNumber, nullableString } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

export const legalMetrologyAuthorizationSchema = z.object({
  id: z.number(),
  unitId: nullableNumber,
  kind: z.string(),
  authority: nullableString,
  number: z.string(),
  region: nullableString,
  instrumentCategories: z.array(z.enum(LEGAL_INSTRUMENT_CATEGORIES)),
  scopeDescription: nullableString,
  capabilities: z.array(z.string()),
  validFrom: nullableString,
  validUntil: nullableString,
  markSupply: z.record(z.string(), z.string()),
  notes: nullableString,
  updatedAt: z.string(),
});
export type LegalMetrologyAuthorization = z.infer<
  typeof legalMetrologyAuthorizationSchema
>;

export const legalMetrologyAuthorizationsResponseSchema = z.object({
  authorizations: z.array(legalMetrologyAuthorizationSchema),
});
export type LegalMetrologyAuthorizationsResponse = z.infer<
  typeof legalMetrologyAuthorizationsResponseSchema
>;

const AUTHORIZATIONS_LABEL = "Autorizações de metrologia legal";

export const legalMetrologyAuthorizationEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/legal-metrology/authorizations",
    response: legalMetrologyAuthorizationsResponseSchema,
    failure: uiText("Falha ao carregar as autorizações"),
    policy: "cloud-only",
    desktopLabel: AUTHORIZATIONS_LABEL,
    permission: { settings: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/legal-metrology/authorizations",
    body: LegalMetrologyAuthorizationInputSchema,
    response: legalMetrologyAuthorizationSchema,
    status: 201,
    failure: uiText("Falha ao salvar a autorização"),
    policy: "cloud-only",
    desktopLabel: AUTHORIZATIONS_LABEL,
    permission: { settings: ["update"] },
  }),
  update: endpoint({
    method: "put",
    path: "/api/legal-metrology/authorizations/:id",
    params: z.object({ id: routeId }),
    body: LegalMetrologyAuthorizationInputSchema,
    response: legalMetrologyAuthorizationSchema,
    failure: uiText("Falha ao salvar a autorização"),
    policy: "cloud-only",
    desktopLabel: AUTHORIZATIONS_LABEL,
    permission: { settings: ["update"] },
  }),
  delete: endpoint({
    method: "delete",
    path: "/api/legal-metrology/authorizations/:id",
    params: z.object({ id: routeId }),
    response: z.object({ deleted: z.literal(true) }),
    failure: uiText("Falha ao remover a autorização"),
    policy: "cloud-only",
    desktopLabel: AUTHORIZATIONS_LABEL,
    permission: { settings: ["update"] },
  }),
} as const satisfies EndpointGroup;

export const assetModelApprovalSchema = z.object({
  id: z.number(),
  kind: z.string(),
  number: z.string(),
  issuer: nullableString,
  url: nullableString,
  notes: nullableString,
  createdAt: z.string(),
});
export type AssetModelApproval = z.infer<typeof assetModelApprovalSchema>;

export const assetModelApprovalsResponseSchema = z.object({
  approvals: z.array(assetModelApprovalSchema),
});

const APPROVALS_LABEL = "Aprovações de modelo";

export const assetModelApprovalEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/assets/:id/model-approvals",
    params: z.object({ id: z.string().min(1) }),
    response: assetModelApprovalsResponseSchema,
    failure: uiText("Falha ao carregar as aprovações de modelo"),
    policy: "cloud-only",
    desktopLabel: APPROVALS_LABEL,
    permission: { equipment: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/assets/:id/model-approvals",
    params: z.object({ id: z.string().min(1) }),
    body: AssetModelApprovalInputSchema,
    response: assetModelApprovalSchema,
    status: 201,
    failure: uiText("Falha ao salvar a aprovação de modelo"),
    policy: "cloud-only",
    desktopLabel: APPROVALS_LABEL,
    permission: { equipment: ["update"] },
  }),
  delete: endpoint({
    method: "delete",
    path: "/api/assets/:id/model-approvals/:approvalId",
    params: z.object({ id: z.string().min(1), approvalId: routeId }),
    response: z.object({ deleted: z.literal(true) }),
    failure: uiText("Falha ao remover a aprovação de modelo"),
    policy: "cloud-only",
    desktopLabel: APPROVALS_LABEL,
    permission: { equipment: ["update"] },
  }),
} as const satisfies EndpointGroup;
