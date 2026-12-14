import { createRouter } from "../../../server/router";
import { onboardingEndpoints } from "@calibra-facil/contracts";

import {
  requireLabProtected,
  requireOrgType,
  type AuthVariables,
} from "../../../middleware/permission";
import { getActivationChecklist } from "../activation-checklist";
import { mount } from "../../../lib/endpoint-mount";

const PREFIX = "/api/onboarding";

export const onboardingRouter = createRouter<{
  Variables: AuthVariables;
}>();

mount(
  onboardingRouter,
  PREFIX,
  onboardingEndpoints.getChecklist,
  [...requireLabProtected, requireOrgType("LAB")],
  async (c) => {
    const member = c.get("member");

    return await getActivationChecklist(member.organizationId);
  },
);
