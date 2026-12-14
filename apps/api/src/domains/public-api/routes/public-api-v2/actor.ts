import type { ClientIpContext } from "../../../../lib/client-ip";
import type { OrgActor } from "../../../../lib/org-context";
import { getPublicApiRequestIp } from "../../public-api";
import type { ApiKeyAuthVariables } from "../../../../middleware/api-key-auth";

export function apiKeyActor(
  apiKey: ApiKeyAuthVariables["apiKey"],
  c: ClientIpContext,
): OrgActor {
  return {
    userId: apiKey.createdBy,
    ipAddress: getPublicApiRequestIp(c),
    userAgent: c.req.header("user-agent") ?? null,
  };
}
