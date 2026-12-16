import {
  asset,
  calibrationJob,
  calibrationRequest,
  calibrationVisit,
  correctiveAction,
  nonConformance,
  personnelCompetence,
  referenceStandard,
  serviceOrder,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { inOrg } from "../lab-scope";

type RecordRoute = {
  path: string;
  table: PgTable;
  id: PgColumn;
  publicId: PgColumn;
};

const RECORD_ROUTES = {
  assets: {
    path: "/dashboard/assets",
    table: asset,
    id: asset.id,
    publicId: asset.publicId,
  },
  capa: {
    path: "/dashboard/capa",
    table: correctiveAction,
    id: correctiveAction.id,
    publicId: correctiveAction.publicId,
  },
  jobs: {
    path: "/dashboard/jobs",
    table: calibrationJob,
    id: calibrationJob.id,
    publicId: calibrationJob.publicId,
  },
  nc: {
    path: "/dashboard/nc",
    table: nonConformance,
    id: nonConformance.id,
    publicId: nonConformance.publicId,
  },
  personnel: {
    path: "/dashboard/personnel",
    table: personnelCompetence,
    id: personnelCompetence.id,
    publicId: personnelCompetence.publicId,
  },
  requests: {
    path: "/dashboard/requests",
    table: calibrationRequest,
    id: calibrationRequest.id,
    publicId: calibrationRequest.publicId,
  },
  "service-orders": {
    path: "/dashboard/service-orders",
    table: serviceOrder,
    id: serviceOrder.id,
    publicId: serviceOrder.publicId,
  },
  standards: {
    path: "/dashboard/standards",
    table: referenceStandard,
    id: referenceStandard.id,
    publicId: referenceStandard.publicId,
  },
  visits: {
    path: "/dashboard/visits",
    table: calibrationVisit,
    id: calibrationVisit.id,
    publicId: calibrationVisit.publicId,
  },
} satisfies Record<string, RecordRoute>;

export type RecordPathKind = keyof typeof RECORD_ROUTES;

export async function recordPath(
  organizationId: string,
  kind: RecordPathKind,
  id: number,
): Promise<string> {
  const route: RecordRoute = RECORD_ROUTES[kind];
  const [row] = await inOrg(organizationId, (o) =>
    o
      .select({ publicId: route.publicId })
      .from(route.table)
      .where(eq(route.id, id))
      .limit(1),
  );
  const publicId = row?.publicId;
  return `${route.path}/${typeof publicId === "string" ? publicId : id}`;
}
