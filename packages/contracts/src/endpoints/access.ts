import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, type EndpointGroup } from "./define";

export const financeAccessResponseSchema = z.object({
  canReadFinancial: z.boolean(),
  canManageFinancial: z.boolean(),
  canExportFinancial: z.boolean(),
  role: z.string(),
});
export type FinanceAccessResponse = z.infer<typeof financeAccessResponseSchema>;

export const accessEndpoints = {
  getFinanceAccess: endpoint({
    method: "get",
    path: "/api/finance/access",
    response: financeAccessResponseSchema,
    failure: uiText("Erro ao carregar acesso financeiro"),
    policy: "cloud-only",
    desktopLabel: "Acesso financeiro",
  }),
} as const satisfies EndpointGroup;
