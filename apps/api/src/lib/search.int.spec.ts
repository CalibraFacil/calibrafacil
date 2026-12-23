import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import { SEARCH_ENTITIES } from "@calibra-facil/db/for-org";
import {
  asset,
  calibrationJob,
  customer,
  serviceOrder,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { truncateAll } from "../../test/integration/db";
import { openAppRoleDb, sqlStateOf } from "../../test/integration/rls";
import { loginAs } from "../../test/integration/setup";
import {
  seedTenant,
  type Tenant,
} from "../../test/integration/tenancy-fixture";
import { insertJob } from "../../test/integration/job-fixtures";
import { seedApiKey } from "../../test/integration/seed";
import { assetsRouter } from "../domains/assets/routes/assets";
import { customersRouter } from "../domains/customers/routes/customers";
import { jobListCondition } from "../domains/jobs/job-list-condition";
import { jobsRouter } from "../domains/jobs/routes/jobs";
import { publicApiRouter } from "../domains/public-api/routes/public-api";
import { serviceOrdersRouter } from "../domains/service-orders/routes/service-orders";
import { orgDb } from "./org-db";
import { resolveTextSearch } from "./search";

vi.mock("./background-jobs", () => ({
  enqueueBackgroundJob: vi.fn().mockResolvedValue({ messageId: "test-noop" }),
}));

const TERM = "Zebrafino";

async function nameEverything(tenant: Tenant, suffix: string): Promise<void> {
  const label = `${TERM} ${suffix}`;
  await db
    .update(calibrationJob)
    .set({ certificateName: label })
    .where(eq(calibrationJob.id, tenant.jobId));
  await db
    .update(asset)
    .set({ name: label })
    .where(eq(asset.id, tenant.assetId));
  await db
    .update(customer)
    .set({ name: label })
    .where(eq(customer.id, tenant.customerId));
  await db
    .update(serviceOrder)
    .set({ serviceOrderNumber: `OS-${TERM}-${suffix}` })
    .where(eq(serviceOrder.id, tenant.serviceOrderId));
}

function idsOf(body: unknown): number[] {
  const list: unknown =
    typeof body === "object" && body !== null && !Array.isArray(body)
      ? Reflect.get(body, "data")
      : body;
  if (!Array.isArray(list)) throw new Error("no list in the response");
  return list.map((row: unknown) =>
    Number(
      typeof row === "object" && row !== null ? Reflect.get(row, "id") : NaN,
    ),
  );
}

async function candidatesAsApp(
  settingOrg: string,
  entity: string,
  askedOrg: string,
  query: string = TERM,
): Promise<number[] | null> {
  const app = openAppRoleDb();
  return app.db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('calibra.organization_id', ${settingOrg}, true)`,
    );
    const rows = await tx.execute<{ ids: string | null }>(
      sql`select array_to_string(calibra_search_candidates(${entity}, ${askedOrg}, ${query}, 100), ',') as ids`,
    );
    const ids = Array.from(rows)[0]?.ids;
    if (ids === null || ids === undefined) return null;
    return ids === "" ? [] : ids.split(",").map(Number);
  });
}

function candidatesFor(
  org: string,
  entity: string,
  query: string,
): Promise<number[] | null> {
  return candidatesAsApp(org, entity, org, query);
}

describe("search candidates under row-level security", () => {
  let a: Tenant;
  let b: Tenant;

  beforeEach(async () => {
    await truncateAll();
    a = await seedTenant("org-search-a");
    b = await seedTenant("org-search-b");
    await nameEverything(a, "A");
    await nameEverything(b, "B");
  });

  it("REQ-SEARCH-3 [HIGH RISK]: the definer function, called as the application role, returns only the rows of the organization it was asked for, for every entity", async () => {
    const own: Record<string, number> = {
      calibration_job: a.jobId,
      asset: a.assetId,
      asset_code: a.assetId,
      asset_intake: a.assetId,
      customer: a.customerId,
      service_order: a.serviceOrderId,
    };
    for (const entity of SEARCH_ENTITIES) {
      expect(await candidatesAsApp(a.orgId, entity, a.orgId), entity).toEqual([
        own[entity],
      ]);
    }
  });

  it("REQ-SEARCH-3 [HIGH RISK]: asking for another laboratory than the one the transaction names is refused, so the function is no oracle into other labs", async () => {
    expect(
      await sqlStateOf(candidatesAsApp(a.orgId, "customer", b.orgId)),
    ).toBe("42501");
    expect(
      await sqlStateOf(candidatesAsApp("", "calibration_job", b.orgId)),
    ).toBe("42501");
  });

  it("REQ-SEARCH-4 [HIGH RISK]: every list search and the command-palette searches answer only the signed-in laboratory's rows", async () => {
    const query = `query=${encodeURIComponent(TERM)}`;
    for (const tenant of [a, b]) {
      loginAs({ userId: tenant.userId, organizationId: tenant.orgId });
      const checks: Array<[string, Response, number]> = [
        [
          "jobs",
          await jobsRouter.request(`/?page=1&limit=25&${query}`),
          tenant.jobId,
        ],
        [
          "assets",
          await assetsRouter.request(`/?page=1&limit=25&${query}`),
          tenant.assetId,
        ],
        [
          "assets search",
          await assetsRouter.request(`/search?${query}`),
          tenant.assetId,
        ],
        [
          "assets intake",
          await assetsRouter.request(`/intake-search?${query}`),
          tenant.assetId,
        ],
        [
          "customers",
          await customersRouter.request(`/?page=1&limit=25&${query}`),
          tenant.customerId,
        ],
        [
          "customers search",
          await customersRouter.request(`/search?${query}`),
          tenant.customerId,
        ],
        [
          "service orders",
          await serviceOrdersRouter.request(`/?page=1&limit=25&${query}`),
          tenant.serviceOrderId,
        ],
      ];
      for (const [name, response, expected] of checks) {
        expect(response.status, name).toBe(200);
        expect(idsOf(await response.json()), name).toEqual([expected]);
      }
    }
  });

  it("REQ-SEARCH-6 [HIGH RISK]: the public API list searches match like the lab's and answer only the API key's laboratory", async () => {
    const issued = new Map<string, number>();
    for (const tenant of [a, b]) {
      const [original] = await db
        .select()
        .from(calibrationJob)
        .where(eq(calibrationJob.id, tenant.jobId));
      if (!original) throw new Error("no job");
      const approved = await insertJob({
        ...original,
        id: undefined,
        publicId: undefined,
        verificationToken: undefined,
        status: "APPROVED",
        approvedAt: new Date("2026-03-01T12:00:00.000Z"),
        jobId: `${original.jobId}-issued`,
        certificateName: `${TERM} issued`,
      });
      issued.set(tenant.orgId, approved.id);
    }

    for (const tenant of [a, b]) {
      const { rawKey } = await seedApiKey({
        organizationId: tenant.orgId,
        createdBy: tenant.userId,
        keyId: `key-search-${tenant.orgId}`,
        scopes: [
          "customers:read",
          "assets:read",
          "jobs:read",
          "certificates:read",
        ],
      });
      const issuedId = issued.get(tenant.orgId);
      const get = (path: string) =>
        publicApiRouter.request(path, { headers: { "x-api-key": rawKey } });
      const query = `query=${encodeURIComponent(TERM)}`;
      const checks: Array<[string, Response, number[]]> = [
        ["customers", await get(`/customers?${query}`), [tenant.customerId]],
        [
          "customers, accents folded",
          await get(`/customers?query=${encodeURIComponent("Zébrafino")}`),
          [tenant.customerId],
        ],
        ["assets", await get(`/assets?${query}`), [tenant.assetId]],
        [
          "jobs by certificate name",
          await get(`/jobs?${query}`),
          [tenant.jobId, Number(issuedId)].toSorted((x, y) => x - y),
        ],
        [
          "certificates",
          await get(`/certificates?${query}`),
          [Number(issuedId)],
        ],
      ];
      for (const [name, response, expected] of checks) {
        expect(response.status, name).toBe(200);
        expect(
          idsOf(await response.json()).toSorted((x, y) => x - y),
          name,
        ).toEqual(expected);
      }
    }
  });

  it("REQ-SEARCH-5: a pattern with more matches than the candidate limit falls back to the plain match, still inside the laboratory", async () => {
    const [original] = await db
      .select()
      .from(calibrationJob)
      .where(eq(calibrationJob.id, a.jobId));
    if (!original) throw new Error("no job");
    const second = await insertJob({
      ...original,
      id: undefined,
      publicId: undefined,
      verificationToken: undefined,
      jobId: `${original.jobId}-2`,
      certificateName: `${TERM} A2`,
    });

    const rows = await orgDb(a.orgId).transaction(async (o) => {
      const search = await resolveTextSearch(o, "calibration_job", TERM, 1);
      expect(search?.kind).toBe("broad");
      return o
        .select({ id: calibrationJob.id })
        .from(calibrationJob)
        .where(
          jobListCondition(
            {
              organizationId: a.orgId,
              selectedUnitScope: "all",
              activeUnitId: a.unitId,
              accessibleUnitIds: [a.unitId],
            },
            { search },
            "America/Sao_Paulo",
          ),
        );
    });
    expect(rows.map((row) => row.id).toSorted((x, y) => x - y)).toEqual(
      [a.jobId, second.id].toSorted((x, y) => x - y),
    );
  });

  it("REQ-SEARCH-7 [HIGH RISK], REQ-SEARCH-9: the searched tables have only per-organization trigram indexes and the function reads no table statistics", async () => {
    const indexes = await db.execute<{ table: string; definition: string }>(sql`
      select tablename as table, indexdef as definition from pg_indexes
       where schemaname = 'public'
         and tablename in ('calibration_job', 'asset', 'customer', 'service_order')
         and (indexdef like '%gin_trgm_ops%' or indexdef like '%calibra_org_trigrams%')
       order by tablename`);
    const rows = Array.from(indexes);
    expect(rows.map((row) => row.table)).toEqual([
      "asset",
      "calibration_job",
      "customer",
      "service_order",
    ]);
    for (const row of rows) {
      expect(row.definition, row.table).not.toContain("gin_trgm_ops");
      expect(row.definition, row.table).toMatch(
        /USING gin \(calibra_org_trigrams\((lab_)?organization_id, ARRAY\[/,
      );
    }

    const keys = await db.execute<{ key: string }>(
      sql`select unnest(calibra_org_trigrams(${a.orgId}, array['CAL-2024 Zebrafino', null])) as key`,
    );
    const list = Array.from(keys).map((row) => row.key);
    expect(list).toContain(`${a.orgId}:zeb`);
    expect(list.every((key) => key.startsWith(`${a.orgId}:`))).toBe(true);

    const source = await db.execute<{ source: string }>(sql`
      select prosrc as source from pg_proc where proname = 'calibra_search_candidates'`);
    expect(Array.from(source)[0]?.source).not.toMatch(/reltuples|pg_class/);
  });

  it("REQ-SEARCH-8: candidates follow the plain match for letter case, LIKE wildcards and accents, and a query without three plain letters in a row falls back", async () => {
    const own: Record<string, number> = {
      calibration_job: a.jobId,
      asset: a.assetId,
      asset_code: a.assetId,
      asset_intake: a.assetId,
      customer: a.customerId,
      service_order: a.serviceOrderId,
    };
    for (const query of ["zEBRAFINO", "Zebra_ino", "ebrafi"]) {
      for (const entity of SEARCH_ENTITIES) {
        expect(await candidatesFor(a.orgId, entity, query), entity).toEqual([
          own[entity],
        ]);
      }
    }

    await db
      .update(customer)
      .set({ name: "Açougue Zebrafino" })
      .where(eq(customer.id, a.customerId));
    expect(await candidatesFor(a.orgId, "customer", "acougue")).toEqual([
      a.customerId,
    ]);
    expect(await candidatesFor(a.orgId, "asset_intake", "Açougue")).toEqual([
      a.assetId,
    ]);
    expect(await candidatesFor(b.orgId, "customer", "acougue")).toEqual([]);

    expect(await candidatesFor(a.orgId, "calibration_job", "Z-e-b")).toBe(null);
  });
});
