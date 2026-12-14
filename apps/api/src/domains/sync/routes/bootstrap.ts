import { createRouter } from "../../../server/router";
import { syncBootstrapPageRequestSchema } from "@calibra-facil/contracts";
import { domainErrorResponse, invalid } from "../../../lib/domain-errors";
import { withLabPermission } from "../../../middleware/permission";
import {
  buildBootstrapPageResponse,
  wantsBootstrapPages,
} from "../bootstrap-pages";
import { updateRequiredBody } from "../minimum-desktop-version";
import { type SyncRouterEnv, getMemberData } from "./env";

export const bootstrapRoutes = createRouter<SyncRouterEnv>().post(
  "/bootstrap",
  ...withLabPermission({ calibration: ["read"] }),
  async (c) => {
    const session = c.get("session");
    const memberData = getMemberData(c);

    const requestBody: unknown = await c.req.json().catch(() => null);
    if (!wantsBootstrapPages(requestBody)) {
      return c.json(updateRequiredBody(null), 426);
    }
    const request = syncBootstrapPageRequestSchema.safeParse(requestBody);
    const page = request.success
      ? await buildBootstrapPageResponse({
          user: session.user,
          member: memberData,
          request: request.data,
        })
      : null;
    if (!page) {
      return domainErrorResponse(
        c,
        invalid("invalid_request", "Requisição de bootstrap inválida."),
      );
    }
    return c.json(page);
  },
);
