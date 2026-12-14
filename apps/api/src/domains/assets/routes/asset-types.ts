import { createRouter } from "../../../server/router";
import { assetTypeEndpoints } from "@calibra-facil/contracts";
import {
  withPermission,
  type AuthVariables,
} from "../../../middleware/permission";
import { findAssetTypeById, listAssetTypes } from "../asset-types";
import { invalid, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";

const PREFIX = "/api/asset-types";

export const assetTypesRouter = createRouter<{ Variables: AuthVariables }>();

mount(
  assetTypesRouter,
  PREFIX,
  assetTypeEndpoints.list,
  withPermission({ equipment: ["read"] }),
  async (_c, { query }) => ({ data: await listAssetTypes(query.query) }),
);

assetTypesRouter.get(
  "/:id",
  ...withPermission({ equipment: ["read"] }),
  async (c) => {
    const id = parseInt(c.req.param("id"), 10);

    if (isNaN(id)) {
      throw invalid("invalid_request", "ID inválido");
    }

    const foundType = await orgDb(c.get("member").organizationId).transaction(
      (o) => findAssetTypeById(id, o),
    );

    if (!foundType) {
      throw notFound("asset_type_not_found", "Tipo de ativo não encontrado");
    }

    return c.json(foundType);
  },
);
