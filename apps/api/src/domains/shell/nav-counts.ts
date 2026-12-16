import type { PermissionCheck } from "@calibra-facil/auth/access";
import type {
  navCountRequestSchema,
  NavCounts,
} from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  calibrationJob,
  calibrationMethod,
  calibrationRequest,
  correctiveAction,
  nonConformance,
} from "@calibra-facil/db/schema";
import { count, type SQL } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { z } from "zod";
import {
  getEffectivePermissionRole,
  hasPermissionLocally,
  memberTimeZone,
  type MemberData,
} from "../../middleware/permission";
import { orgDb } from "../../lib/org-db";
import { resolveTextSearch } from "../../lib/search";
import { jobListCondition } from "../jobs";
import { methodListCondition } from "../methods";
import { capaListCondition, nonConformanceListCondition } from "../quality";
import { navStatsWindow, readNavStats } from "../reports";
import { countServiceOrdersForLab } from "../service-orders";
import { calibrationRequestListCondition } from "../visits";

export type NavCountRequestInput = z.output<typeof navCountRequestSchema>;

type NavCountMember = MemberData &
  Parameters<typeof jobListCondition>[0] &
  Parameters<typeof countServiceOrdersForLab>[1];

const LIST_PERMISSIONS = {
  jobs: { calibration: ["read"] },
  serviceOrders: { service_order: ["read"] },
  requests: { request: ["read"] },
  nonConformances: { non_conformance: ["read"] },
  capas: { capa: ["read"] },
  methods: { template: ["read"] },
} satisfies Record<NavCountRequestInput["list"], PermissionCheck>;

const STATS_PERMISSION = {
  calibration: ["read"],
} satisfies PermissionCheck;

function may(member: NavCountMember, permissions: PermissionCheck): boolean {
  return hasPermissionLocally(
    getEffectivePermissionRole(member, permissions),
    permissions,
  );
}

async function countWhere(
  o: OrgDb,
  table: PgTable,
  where: SQL | undefined,
): Promise<number> {
  const [row] = await o.select({ total: count() }).from(table).where(where);
  return row?.total ?? 0;
}

async function countOne(
  o: OrgDb,
  member: NavCountMember,
  request: NavCountRequestInput,
  now: Date,
): Promise<number> {
  const timeZone = memberTimeZone(member);
  switch (request.list) {
    case "jobs":
      return countWhere(
        o,
        calibrationJob,
        jobListCondition(
          member,
          {
            search: await resolveTextSearch(
              o,
              "calibration_job",
              request.query,
            ),
            status: request.status,
            dueSoon: request.dueSoon,
            overdue: request.overdue,
            technicianId: request.mine ? member.userId : undefined,
          },
          timeZone,
          now,
        ),
      );
    case "serviceOrders":
      return countServiceOrdersForLab(o, member, {
        search: await resolveTextSearch(o, "service_order", request.query),
        status: request.status,
        technicianId: request.mine ? member.userId : undefined,
      });
    case "requests":
      return countWhere(
        o,
        calibrationRequest,
        calibrationRequestListCondition(member, request),
      );
    case "nonConformances":
      return countWhere(
        o,
        nonConformance,
        nonConformanceListCondition(member.organizationId, request),
      );
    case "capas":
      return countWhere(
        o,
        correctiveAction,
        capaListCondition(member.organizationId, request, timeZone),
      );
    case "methods":
      return countWhere(
        o,
        calibrationMethod,
        methodListCondition(member.organizationId, request),
      );
  }
}

export async function readNavCounts(
  member: NavCountMember,
  requests: readonly NavCountRequestInput[],
  now: Date = new Date(),
): Promise<NavCounts> {
  return orgDb(member.organizationId).transaction(async (o) => {
    const lists: Array<number | null> = [];
    for (const request of requests) {
      lists.push(
        may(member, LIST_PERMISSIONS[request.list])
          ? await countOne(o, member, request, now)
          : null,
      );
    }
    const stats = may(member, STATS_PERMISSION)
      ? await readNavStats(
          o,
          navStatsWindow(member, memberTimeZone(member), now),
        )
      : null;
    return { lists, stats };
  });
}
