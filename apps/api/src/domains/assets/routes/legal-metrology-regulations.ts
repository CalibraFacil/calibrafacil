import { createRouter } from "../../../server/router";
import { listLegalMetrologyRegulations } from "../legal-metrology-regulations";
import {
  withPermission,
  type AuthVariables,
} from "../../../middleware/permission";

export const legalMetrologyRegulationsRouter = createRouter<{
  Variables: AuthVariables;
}>().get("/", ...withPermission({ equipment: ["read"] }), async (c) => {
  const rows = await listLegalMetrologyRegulations();

  return c.json({ data: rows });
});
