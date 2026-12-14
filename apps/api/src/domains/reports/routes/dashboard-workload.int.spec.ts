import { addCalendarDays, labToday } from "@calibra-facil/shared";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  calibrationRequest,
  calibrationRequestItem,
  customer,
  organization,
  service,
  user,
  member,
} from "@calibra-facil/db/schema";
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { insertJobs } from "../../../../test/integration/job-fixtures";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { loginAs, logout } from "../../../../test/integration/setup";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { dashboardRouter } from "./dashboard";

const NOW = new Date("2026-01-01T00:00:00.000Z");

type Fixture = Awaited<ReturnType<typeof seedFixture>>;

async function seedFixture(orgId: string) {
  const org = await seedOrg({ orgId, userId: `user-${orgId}`, role: "admin" });
  const clientOrgId = `client-${orgId}`;
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: clientOrgId,
      name: `Client ${clientOrgId}`,
      slug: clientOrgId,
      createdAt: NOW,
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );
  const [customerRow] = await db
    .insert(customer)
    .values({
      name: `Customer of ${orgId}`,
      labOrganizationId: orgId,
      authOrganizationId: clientOrgId,
    })
    .returning({ id: customer.id });
  const [typeRow] = await db
    .insert(assetType)
    .values({ name: `Type ${orgId}`, slug: `type-${orgId}`, definition: [] })
    .returning({ id: assetType.id });
  const [serviceRow] = await db
    .insert(service)
    .values({
      organizationId: orgId,
      unitId: org.unitId,
      name: `Service ${orgId}`,
      isActive: true,
    })
    .returning({ id: service.id });
  if (!customerRow || !typeRow || !serviceRow) throw new Error("seed failed");
  return {
    ...org,
    orgId,
    customerId: customerRow.id,
    assetTypeId: typeRow.id,
    serviceId: serviceRow.id,
    clientOrgId,
  };
}

let tagCounter = 0;

async function seedAsset(fixture: Fixture): Promise<number> {
  tagCounter += 1;
  const tag = `TAG-${fixture.orgId}-${tagCounter}`;
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: fixture.unitId,
        customerId: fixture.customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${fixture.customerId})`,
        assetTypeId: fixture.assetTypeId,
        name: "Instrument",
        serialNumber: `SN-${tag}`,
        tag,
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("asset insert failed");
  return row.id;
}

async function seedTechnician(fixture: Fixture, id: string, name: string) {
  await db.insert(user).values({ id, name, email: `${id}@lab.test` });
  await db.insert(member).values({
    id: `member-${fixture.orgId}-${id}`,
    organizationId: fixture.orgId,
    userId: id,
    role: "technician",
    createdAt: NOW,
  });
}

type SeedStatus =
  | "DRAFT"
  | "IN_PROGRESS"
  | "REVIEW"
  | "REJECTED"
  | "APPROVED"
  | "CANCELED";

async function seedJob(
  fixture: Fixture,
  options: {
    status: SeedStatus;
    dueDate?: Date | null;
    technicianId?: string | null;
    approvedAt?: Date | null;
  },
): Promise<number> {
  tagCounter += 1;
  const assetId = await seedAsset(fixture);
  const [row] = await insertJobs({
    jobId: `${fixture.orgId}-J${tagCounter}`,
    organizationId: fixture.orgId,
    unitId: fixture.unitId,
    customerId: fixture.customerId,
    assetId,
    serviceId: fixture.serviceId,
    createdBy: fixture.userId,
    status: options.status,
    dueDate: options.dueDate ?? null,
    technicianId: options.technicianId ?? null,
    approvedAt: options.approvedAt ?? null,
    methodSnapshot: {
      methodId: 1,
      methodName: "Test Method",
      methodVersion: 1,
      dataFields: [],
      variableBindings: [],
      formulas: [],
      measurementModels: [],
      validations: [],
      uncertaintyParams: [],
    },
    certificateName: `cert-${tagCounter}`,
  });
  if (!row) throw new Error("job insert failed");
  return row.id;
}

async function seedConvertedRequest(
  fixture: Fixture,
  jobIds: number[],
  requestedDueDate: Date | null,
): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationRequest)
      .values({
        organizationId: fixture.orgId,
        unitId: fixture.unitId,
        customerId: fixture.customerId,
        authOrganizationId: fixture.clientOrgId,
        status: "CONVERTED",
        submittedBy: fixture.userId,
        requestedDueDate,
        convertedAt: NOW,
      })
      .returning({ id: calibrationRequest.id }),
  );
  if (!row) throw new Error("request insert failed");
  for (const jobId of jobIds) {
    const assetId = await seedAsset(fixture);
    await db.insert(calibrationRequestItem).values({
      organizationId: fixture.orgId,
      requestId: row.id,
      assetId,
      convertedJobId: jobId,
    });
  }
  return row.id;
}

const today = labToday();
const day = (offset: number) => addCalendarDays(today, offset);

type TechnicianRow = { technicianId: string | null };

describe("dashboard workload and request progress", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("buckets the open work by the jobs list's due windows, per technician, inside the caller's organization", async () => {
    const lab = await seedFixture("org-a");
    const other = await seedFixture("org-b");
    await seedTechnician(lab, "tech-ana", "Ana");
    await seedTechnician(lab, "tech-bia", "Bia");

    await seedJob(lab, {
      status: "IN_PROGRESS",
      dueDate: day(-2),
      technicianId: "tech-ana",
    });
    await seedJob(lab, {
      status: "REVIEW",
      dueDate: day(-1),
      technicianId: "tech-ana",
    });
    await seedJob(lab, {
      status: "DRAFT",
      dueDate: day(0),
      technicianId: "tech-ana",
    });
    await seedJob(lab, {
      status: "DRAFT",
      dueDate: day(7),
      technicianId: "tech-bia",
    });
    await seedJob(lab, {
      status: "DRAFT",
      dueDate: day(8),
      technicianId: "tech-bia",
    });
    await seedJob(lab, {
      status: "REJECTED",
      dueDate: day(-3),
      technicianId: "tech-bia",
    });
    await seedJob(lab, { status: "IN_PROGRESS", dueDate: day(1) });
    await seedJob(lab, {
      status: "APPROVED",
      dueDate: day(-5),
      technicianId: "tech-ana",
      approvedAt: new Date(),
    });
    await seedJob(lab, {
      status: "APPROVED",
      technicianId: "tech-bia",
      approvedAt: new Date(Date.now() - 30 * 86_400_000),
    });
    await seedJob(lab, {
      status: "CANCELED",
      dueDate: day(0),
      technicianId: "tech-ana",
    });

    await seedJob(other, { status: "DRAFT", dueDate: day(-1) });
    await seedJob(other, { status: "DRAFT", dueDate: day(0) });

    loginAs({ userId: lab.userId, organizationId: "org-a" });
    const res = await dashboardRouter.request("/workload");
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.today).toBe(calendarDateKey(today));
    expect(body.overdue).toBe(2);
    expect(body.dueSoon).toBe(3);
    expect(body.days).toHaveLength(8);
    expect(body.days[0]).toEqual({ date: calendarDateKey(day(0)), count: 1 });
    expect(body.days[1]).toEqual({ date: calendarDateKey(day(1)), count: 1 });
    expect(body.days[7]).toEqual({ date: calendarDateKey(day(7)), count: 1 });
    expect(
      body.days.reduce(
        (sum: number, entry: { count: number }) => sum + entry.count,
        0,
      ),
    ).toBe(body.dueSoon);
    expect(body.approvedRecent).toBe(1);

    const byId = new Map(
      body.technicians.map((row: TechnicianRow) => [row.technicianId, row]),
    );
    expect(byId.get("tech-ana")).toEqual({
      technicianId: "tech-ana",
      technicianName: "Ana",
      open: 3,
      overdue: 2,
      dueSoon: 1,
      approvedRecent: 1,
    });
    expect(byId.get("tech-bia")).toEqual({
      technicianId: "tech-bia",
      technicianName: "Bia",
      open: 3,
      overdue: 0,
      dueSoon: 1,
      approvedRecent: 0,
    });
    expect(byId.get(null)).toEqual({
      technicianId: null,
      technicianName: null,
      open: 1,
      overdue: 0,
      dueSoon: 1,
      approvedRecent: 0,
    });
    expect(body.technicians[0].technicianId).toBe("tech-ana");
  });

  it("reports each converted request with work open: done over converted, overdue, next due and the customer's date", async () => {
    const lab = await seedFixture("org-a");
    const other = await seedFixture("org-b");

    const late = await seedConvertedRequest(
      lab,
      [
        await seedJob(lab, { status: "APPROVED", approvedAt: new Date() }),
        await seedJob(lab, { status: "IN_PROGRESS", dueDate: day(-1) }),
        await seedJob(lab, { status: "REVIEW", dueDate: day(2) }),
        await seedJob(lab, { status: "CANCELED", dueDate: day(-4) }),
      ],
      null,
    );
    const onTime = await seedConvertedRequest(
      lab,
      [await seedJob(lab, { status: "DRAFT", dueDate: day(5) })],
      new Date(`${calendarDateKey(day(6))}T00:00:00.000Z`),
    );
    await seedConvertedRequest(
      lab,
      [await seedJob(lab, { status: "APPROVED", approvedAt: new Date() })],
      null,
    );
    await seedConvertedRequest(
      other,
      [await seedJob(other, { status: "DRAFT", dueDate: day(-1) })],
      null,
    );

    loginAs({ userId: lab.userId, organizationId: "org-a" });
    const res = await dashboardRouter.request("/request-progress");
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.total).toBe(2);
    expect(body.requests.map((row: { id: number }) => row.id)).toEqual([
      late,
      onTime,
    ]);
    expect(body.requests[0]).toMatchObject({
      id: late,
      total: 3,
      done: 1,
      inReview: 1,
      overdue: 1,
      nextDueDate: calendarDateKey(day(-1)),
      requestedDueDate: null,
    });
    expect(body.requests[1]).toMatchObject({
      id: onTime,
      total: 1,
      done: 0,
      overdue: 0,
      nextDueDate: calendarDateKey(day(5)),
      requestedDueDate: calendarDateKey(day(6)),
    });
    expect(typeof body.requests[0].lastActivityAt).toBe("string");
  });

  it("answers 401 without a session", async () => {
    logout();
    const workload = await dashboardRouter.request("/workload");
    const progress = await dashboardRouter.request("/request-progress");
    expect(workload.status).toBe(401);
    expect(progress.status).toBe(401);
  });
});
