import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import {
  portalAccessesResponseSchema,
  portalBrandingResponseSchema,
  portalPrivacyResponseSchema,
  portalSetActiveAccessRequestSchema,
} from "../portal-shell";
import { endpoint, type EndpointGroup } from "./define";

export const PORTAL_DESKTOP_LABEL = "Portal do cliente";

export const portalShellEndpoints = {
  branding: endpoint({
    method: "get",
    path: "/api/portal/branding",
    response: portalBrandingResponseSchema,
    failure: uiText("Falha ao carregar a identidade do laboratório."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  privacy: endpoint({
    method: "get",
    path: "/api/portal/privacy",
    response: portalPrivacyResponseSchema,
    failure: uiText("Falha ao carregar o aviso de privacidade."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  accesses: endpoint({
    method: "get",
    path: "/api/portal/accesses",
    response: portalAccessesResponseSchema,
    failure: uiText("Falha ao carregar os acessos"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  setActiveAccess: endpoint({
    method: "post",
    path: "/api/portal/accesses/active",
    body: portalSetActiveAccessRequestSchema,
    response: z.object({ activeAccessId: z.number() }),
    failure: uiText("Falha ao trocar de cliente"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
