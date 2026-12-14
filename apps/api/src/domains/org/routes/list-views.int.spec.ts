import { db } from "@calibra-facil/db";
import { listView, member, user } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { truncateAll } from "../../../../test/integration/db";
import { loginAs } from "../../../../test/integration/setup";
import { seedOrg } from "../../../../test/integration/seed";
import { listViewsRouter } from "./list-views";

const JSON_HEADERS = { "content-type": "application/json" };

async function addMember(
  orgId: string,
  userId: string,
  role: "admin" | "technician",
) {
  await db.insert(user).values({
    id: userId,
    name: `User ${userId}`,
    email: `${userId}@lab.test`,
  });
  await db.insert(member).values({
    id: `member-${orgId}-${userId}`,
    organizationId: orgId,
    userId,
    role,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
}

function create(body: Record<string, unknown>) {
  return listViewsRouter.request("/", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      listKey: "jobs",
      params: { status: "REVIEW" },
      ...body,
    }),
  });
}

async function names(list = "jobs") {
  const res = await listViewsRouter.request(`/?list=${list}`, {
    headers: JSON_HEADERS,
  });
  expect(res.status).toBe(200);
  const body: { data: { name: string }[] } = await res.json();
  return body.data.map((view) => view.name);
}

describe("listViewsRouter: real DB, real RBAC", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("a laboratory sees only its own views", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    loginAs({ userId: orgB.userId, organizationId: orgB.orgId });
    expect((await create({ name: "Visão B", scope: "lab" })).status).toBe(201);
    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    expect((await create({ name: "Visão A", scope: "lab" })).status).toBe(201);
    expect(await names()).toEqual(["Visão A"]);
  });

  it("a personal view is visible only to its owner; a lab view to everyone, first", async () => {
    const org = await seedOrg({ orgId: "org-p", role: "admin" });
    await addMember(org.orgId, "tech-1", "technician");
    loginAs({ userId: org.userId, organizationId: org.orgId });
    await create({ name: "Minha", scope: "personal" });
    await create({ name: "Do laboratório", scope: "lab" });
    expect(await names()).toEqual(["Do laboratório", "Minha"]);
    loginAs({ userId: "tech-1", organizationId: org.orgId });
    expect(await names()).toEqual(["Do laboratório"]);
    expect(await names("assets")).toEqual([]);
  });

  it("only who may change the settings creates, renames or deletes a lab view", async () => {
    const org = await seedOrg({ orgId: "org-r", role: "admin" });
    await addMember(org.orgId, "tech-2", "technician");
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const created = await create({ name: "Atrasadas", scope: "lab" });
    const { id } = await created.json();

    loginAs({ userId: "tech-2", organizationId: org.orgId });
    expect((await create({ name: "Minha lab", scope: "lab" })).status).toBe(
      403,
    );
    const rename = await listViewsRouter.request(`/${id}`, {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({ name: "Outra" }),
    });
    expect(rename.status).toBe(403);
    const remove = await listViewsRouter.request(`/${id}`, {
      method: "DELETE",
    });
    expect(remove.status).toBe(403);
    expect(
      await db.select().from(listView).where(eq(listView.id, id)),
    ).toHaveLength(1);

    expect((await create({ name: "Só minha", scope: "personal" })).status).toBe(
      201,
    );
  });

  it("another member's personal view is not found, not editable", async () => {
    const org = await seedOrg({ orgId: "org-o", role: "admin" });
    await addMember(org.orgId, "tech-3", "technician");
    loginAs({ userId: "tech-3", organizationId: org.orgId });
    const created = await create({ name: "Da técnica", scope: "personal" });
    const { id } = await created.json();
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const remove = await listViewsRouter.request(`/${id}`, {
      method: "DELETE",
    });
    expect(remove.status).toBe(404);
  });

  it("refuses an unknown list and an empty name", async () => {
    const org = await seedOrg({ orgId: "org-v", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect((await create({ name: "  ", scope: "personal" })).status).toBe(400);
    expect(
      (await create({ name: "X", scope: "personal", listKey: "audit" })).status,
    ).toBe(400);
  });
});
