import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { CertificateLanguageSchema } from "@calibra-facil/schemas";

import { endpoint, type EndpointGroup } from "./define";

export const certificateLanguageSettingsSchema = z.object({
  language: CertificateLanguageSchema,
});
export type CertificateLanguageSettings = z.infer<
  typeof certificateLanguageSettingsSchema
>;

const DESKTOP_LABEL = "Idioma dos certificados";

export const certificateLanguageEndpoints = {
  get: endpoint({
    method: "get",
    path: "/api/certificate-language",
    response: certificateLanguageSettingsSchema,
    failure: uiText("Falha ao carregar o idioma dos certificados"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { settings: ["read"] },
  }),
  update: endpoint({
    method: "put",
    path: "/api/certificate-language",
    body: certificateLanguageSettingsSchema,
    response: certificateLanguageSettingsSchema,
    failure: uiText("Falha ao salvar o idioma dos certificados"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { settings: ["update"] },
  }),
} as const satisfies EndpointGroup;
