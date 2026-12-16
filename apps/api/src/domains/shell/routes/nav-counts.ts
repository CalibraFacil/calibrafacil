import { dashboardEndpoints } from "@calibra-facil/contracts";
import { createRouter } from "../../../server/router";
import { mount } from "../../../lib/endpoint-mount";
import {
  requireLabProtected,
  type AuthVariables,
} from "../../../middleware/permission";
import { readNavCounts } from "../nav-counts";

export const navCountsRouter = createRouter<{ Variables: AuthVariables }>();

mount(
  navCountsRouter,
  "/api/dashboard",
  dashboardEndpoints.getNavCounts,
  requireLabProtected,
  (c, { body }) => readNavCounts(c.get("member"), body.lists),
);
