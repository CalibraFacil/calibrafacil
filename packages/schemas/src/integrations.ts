import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

export const ContaAzulAppCredentialsSchema = z.object({
  clientId: z
    .string()
    .trim()
    .min(1, uiText("Informe o Client ID."))
    .max(200, uiText("O Client ID tem no máximo 200 caracteres."))
    .regex(/^\S*$/, uiText("O Client ID não tem espaços.")),
  clientSecret: z
    .string()
    .trim()
    .min(1, uiText("Informe o Client Secret."))
    .max(500, uiText("O Client Secret tem no máximo 500 caracteres."))
    .regex(/^\S*$/, uiText("O Client Secret não tem espaços.")),
});

export type ContaAzulAppCredentialsInput = z.infer<
  typeof ContaAzulAppCredentialsSchema
>;
