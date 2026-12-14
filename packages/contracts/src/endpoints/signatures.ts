import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, type EndpointGroup } from "./define";

const signatureDimensionsSchema = z.object({
  width: z.number(),
  height: z.number(),
});

export const mySignatureResponseSchema = z.union([
  z.object({ hasSignature: z.literal(false) }),
  z.object({
    hasSignature: z.literal(true),
    url: z.string(),
    dimensions: signatureDimensionsSchema,
    uploadedAt: z.string().nullable().optional(),
  }),
]);
export type MySignatureResponse = z.infer<typeof mySignatureResponseSchema>;

export const signatureUploadResponseSchema = z.object({
  message: z.string(),
  dimensions: signatureDimensionsSchema,
});
export type SignatureUploadResponse = z.infer<
  typeof signatureUploadResponseSchema
>;

const DESKTOP_LABEL = "Assinatura visual";

export const signatureEndpoints = {
  getMine: endpoint({
    method: "get",
    path: "/api/signatures/my-signature",
    response: mySignatureResponseSchema,
    failure: uiText("Não foi possível carregar a assinatura"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
    permission: { calibration: ["read"] },
  }),
  uploadMine: endpoint({
    method: "post",
    path: "/api/signatures/my-signature",
    response: signatureUploadResponseSchema,
    failure: uiText("Falha ao enviar a assinatura"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
    permission: { calibration: ["read"] },
  }),
  deleteMine: endpoint({
    method: "delete",
    path: "/api/signatures/my-signature",
    response: z.object({ message: z.string() }),
    failure: uiText("Falha ao excluir a assinatura"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
    permission: { calibration: ["read"] },
  }),
} as const satisfies EndpointGroup;
