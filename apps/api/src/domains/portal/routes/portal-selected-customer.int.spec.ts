import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@calibra-facil/db";
import { asset, assetType } from "@calibra-facil/db/schema";
import { portalRouter } from "./portal";
import { loginAsPortal } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { insertJobs } from "../../../../test/integration/job-fixtures";
import {
  portalAccessIdOf,
  seedPortalContext,
  seedPortalCustomer,
  seedService,
} from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const ORIGIN = { origin: "http://localhost" };

async function get(path: string): Promise<{ status: number; text: string }> {
  const response = await portalRouter.request(path, { headers: ORIGIN });
  return { status: response.status, text: await response.text() };
}

type Seeded = {
  portalUserId: string;
  first: { accessId: number; jobId: number; code: string };
  second: { accessId: number; jobId: number; code: string };
};

let world: Seeded;

async function seedIssuedCertificate(params: {
  labOrgId: string;
  labUnitId: number;
  customerId: number;
  assetTypeId: number;
  serviceId: number;
  portalUserId: string;
  code: string;
}) {
  const [assetRow] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.labUnitId,
        customerId: params.customerId,
        labOrganizationId: params.labOrgId,
        assetTypeId: params.assetTypeId,
        name: `Ativo ${params.code}`,
        serialNumber: `SN-${params.code}`,
        tag: `TAG-${params.code}`,
        status: "ACTIVE",
      })
      .returning({ id: asset.id }),
  );
  if (!assetRow) throw new Error("asset not seeded");
  const [job] = await insertJobs({
    jobId: params.code,
    certificateName: params.code,
    organizationId: params.labOrgId,
    unitId: params.labUnitId,
    customerId: params.customerId,
    assetId: assetRow.id,
    serviceId: params.serviceId,
    createdBy: params.portalUserId,
    status: "APPROVED",
    approvedAt: new Date("2026-03-10T12:00:00.000Z"),
    performedAt: new Date("2026-03-10T12:00:00.000Z"),
    approvedBy: params.portalUserId,
    certificateUrl: `https://certificates.calibrafacil.com/org/test/${params.code}.pdf`,
    methodSnapshot: {
      methodId: 0,
      methodName: "Metodo",
      methodVersion: 1,
      accreditedScope: false,
      dataFields: [],
      variableBindings: [],
      formulas: [],
      measurementModels: [],
      validations: [],
      uncertaintyParams: [],
    },
  });
  if (!job) throw new Error("job not seeded");
  return job.id;
}

describe("portal: a person with two customers sees only the selected one", () => {
  beforeAll(async () => {
    await truncateAll();
    const [type] = await db
      .insert(assetType)
      .values({ name: "Balanca", slug: "balanca", definition: [] })
      .returning({ id: assetType.id });
    if (!type) throw new Error("asset type not seeded");
    const ctx = await seedPortalContext({
      labOrgId: "lab-two-customers",
      portalUserId: "user-two-customers",
      customerName: "Primeira Ltda",
    });
    const secondCustomerId = await seedPortalCustomer({
      labOrgId: ctx.labOrgId,
      portalUserId: ctx.portalUserId,
      customerName: "Segunda Ltda",
    });
    const serviceId = await seedService({
      organizationId: ctx.labOrgId,
      unitId: ctx.labUnitId,
      name: "Calibracao",
    });
    const base = {
      labOrgId: ctx.labOrgId,
      labUnitId: ctx.labUnitId,
      assetTypeId: type.id,
      serviceId,
      portalUserId: ctx.portalUserId,
    };
    world = {
      portalUserId: ctx.portalUserId,
      first: {
        accessId: ctx.accessId,
        code: "CERT-FIRST",
        jobId: await seedIssuedCertificate({
          ...base,
          customerId: ctx.customerId,
          code: "CERT-FIRST",
        }),
      },
      second: {
        accessId: await portalAccessIdOf(ctx.portalUserId, {
          customerId: secondCustomerId,
        }),
        code: "CERT-SECOND",
        jobId: await seedIssuedCertificate({
          ...base,
          customerId: secondCustomerId,
          code: "CERT-SECOND",
        }),
      },
    };
  }, 120_000);

  it("lists only the selected customer's certificates, for either selection", async () => {
    const pairs: [Seeded["first"], Seeded["first"]][] = [
      [world.first, world.second],
      [world.second, world.first],
    ];
    for (const [selected, other] of pairs) {
      loginAsPortal({
        userId: world.portalUserId,
        accessId: selected.accessId,
      });
      const list = await get("/certificates");
      expect(list.status).toBe(200);
      expect(list.text).toContain(selected.code);
      expect(list.text).not.toContain(other.code);
      expect(JSON.parse(list.text).pagination.total).toBe(1);
    }
  });

  it("refuses the other customer's certificate by id, number and download", async () => {
    loginAsPortal({
      userId: world.portalUserId,
      accessId: world.first.accessId,
    });
    for (const param of [world.second.jobId, world.second.code]) {
      for (const suffix of ["", "/download"]) {
        const result = await get(`/certificates/${param}${suffix}`);
        expect(result.status).toBe(404);
        expect(result.text).not.toContain(world.second.code);
      }
    }
    expect((await get(`/certificates/${world.first.jobId}`)).status).toBe(200);
  });
});
