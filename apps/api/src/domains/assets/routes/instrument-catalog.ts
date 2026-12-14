import { instrumentCatalogEndpoints } from "@calibra-facil/contracts";

import { createRouter } from "../../../server/router";
import { mount } from "../../../lib/endpoint-mount";
import { forbidden, notFound } from "../../../lib/domain-errors";
import type { AuthVariables } from "../../../middleware/permission";
import {
  canDecideInstrumentCatalog,
  decideInstrumentCatalogModels,
  readInstrumentCatalogModel,
  readInstrumentCatalogReview,
  searchInstrumentCatalog,
} from "../instrument-catalog";

const PREFIX = "/api/instrument-catalog";

export const instrumentCatalogRouter = createRouter<{
  Variables: AuthVariables;
}>();

mount(
  instrumentCatalogRouter,
  PREFIX,
  instrumentCatalogEndpoints.search,
  async (_c, { query }) => ({
    data: await searchInstrumentCatalog(query),
  }),
);

mount(
  instrumentCatalogRouter,
  PREFIX,
  instrumentCatalogEndpoints.model,
  async (_c, { params }) => {
    const option = await readInstrumentCatalogModel(params.id);
    if (!option) {
      throw notFound(
        "catalog_model_not_found",
        "Modelo não encontrado no catálogo",
      );
    }
    return option;
  },
);

mount(
  instrumentCatalogRouter,
  PREFIX,
  instrumentCatalogEndpoints.review,
  async (c) => readInstrumentCatalogReview(c.get("member").organizationId),
);

mount(
  instrumentCatalogRouter,
  PREFIX,
  instrumentCatalogEndpoints.decide,
  async (c, { body }) => {
    const member = c.get("member");
    if (!(await canDecideInstrumentCatalog(member.organizationId))) {
      throw forbidden(
        "catalog_review_not_allowed",
        "A conferência do catálogo é feita pelo laboratório que administra a instalação",
      );
    }
    const changed = await decideInstrumentCatalogModels({
      userId: member.userId,
      modelIds: body.modelIds,
      decision: body.decision,
    });
    return { changed };
  },
);
