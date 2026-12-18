import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, routeId, type EndpointGroup } from "./define";

const labelSchema = z.object({ id: z.number(), label: z.string() });
const idParams = z.object({ id: routeId });

export const entityLabelEndpoints = {
  getNonConformance: endpoint({
    method: "get",
    path: "/api/nc/:id/label",
    params: idParams,
    response: labelSchema,
    failure: uiText("Falha ao carregar o rótulo da não conformidade"),
    policy: "cloud-only",
    permission: { non_conformance: ["read"] },
  }),
  getCapa: endpoint({
    method: "get",
    path: "/api/capa/:id/label",
    params: idParams,
    response: labelSchema,
    failure: uiText("Falha ao carregar o rótulo da ação corretiva"),
    policy: "cloud-only",
    permission: { capa: ["read"] },
  }),
  getCompetence: endpoint({
    method: "get",
    path: "/api/competences/:id/label",
    params: idParams,
    response: labelSchema,
    failure: uiText("Falha ao carregar o rótulo da competência"),
    policy: "cloud-only",
    permission: { competence: ["read"] },
  }),
} as const satisfies EndpointGroup;
