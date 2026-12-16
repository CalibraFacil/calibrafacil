import { beforeEach, describe, expect, it } from "vitest";
import { notificationsRouter } from "./notifications";
import { db } from "@calibra-facil/db";
import {
  notification,
  notificationPreference,
  type NotificationType,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedNotification(params: {
  recipientUserId: string;
  organizationId: string;
  title: string;
  type?: NotificationType;
  status?: "UNREAD" | "READ" | "ARCHIVED";
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(notification)
      .values({
        recipientUserId: params.recipientUserId,
        organizationId: params.organizationId,
        type: params.type ?? "JOB_APPROVED",
        content: { key: "job.certificate_issued", jobCode: params.title },
        status: params.status ?? "UNREAD",
      })
      .returning({ id: notification.id }),
  );
  if (!row) throw new Error("seedNotification: insert failed");
  return row.id;
}

async function seedSecondUser(params: {
  userId: string;
  organizationId: string;
}): Promise<void> {
  const { user, member } = await import("@calibra-facil/db/schema");
  await db.insert(user).values({
    id: params.userId,
    name: `User ${params.userId}`,
    email: `${params.userId}@lab.test`,
  });
  await db.insert(member).values({
    id: `member-${params.organizationId}-${params.userId}`,
    organizationId: params.organizationId,
    userId: params.userId,
    role: "member",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
}

async function addMembership(params: {
  userId: string;
  organizationId: string;
}): Promise<void> {
  const { member } = await import("@calibra-facil/db/schema");
  await db.insert(member).values({
    id: `member-${params.organizationId}-${params.userId}`,
    organizationId: params.organizationId,
    userId: params.userId,
    role: "admin",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
}

describe("notificationsRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-NOTIF-003: GET / unauthenticated -> 401 (requireLabAuth)", async () => {
    logout();
    const res = await notificationsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-NOTIF-003: POST /mark-read unauthenticated -> 401", async () => {
    logout();
    const res = await notificationsRouter.request("/mark-read", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ notificationIds: [1] }),
    });
    expect(res.status).toBe(401);
  });

  it("REQ-NOTIF-001: GET / returns only the principal's own notifications (user + org scope)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    await seedSecondUser({ userId: "user-other", organizationId: orgA.orgId });
    await addMembership({ userId: orgA.userId, organizationId: orgB.orgId });

    await seedNotification({
      recipientUserId: orgA.userId,
      organizationId: orgA.orgId,
      title: "Mine",
    });
    await seedNotification({
      recipientUserId: "user-other",
      organizationId: orgA.orgId,
      title: "OtherUserSameOrg",
    });
    await seedNotification({
      recipientUserId: orgA.userId,
      organizationId: orgB.orgId,
      title: "MyUserOtherOrg",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await notificationsRouter.request("/", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    const titles = body.data.map(
      (n: { content: { jobCode: string } }) => n.content.jobCode,
    );
    expect(titles).toContain("Mine");
    expect(titles).not.toContain("OtherUserSameOrg");
    expect(titles).not.toContain("MyUserOtherOrg");
    expect(body.pagination.total).toBe(1);
  });

  it("REQ-NOTIF-001: GET /unread-count counts only the principal's own unread (user + org scope)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    await seedSecondUser({ userId: "user-other", organizationId: orgA.orgId });
    await addMembership({ userId: orgA.userId, organizationId: orgB.orgId });

    await seedNotification({
      recipientUserId: orgA.userId,
      organizationId: orgA.orgId,
      title: "Mine",
      status: "UNREAD",
    });
    await seedNotification({
      recipientUserId: "user-other",
      organizationId: orgA.orgId,
      title: "OtherUserSameOrg",
      status: "UNREAD",
    });
    await seedNotification({
      recipientUserId: orgA.userId,
      organizationId: orgB.orgId,
      title: "MyUserOtherOrg",
      status: "UNREAD",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await notificationsRouter.request("/unread-count", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.count).toBe(1);
  });

  it("REQ-NOTIF-002: POST /mark-read cannot mark another user's notification in the same org (no-op)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    await seedSecondUser({ userId: "user-other", organizationId: orgA.orgId });

    const foreignId = await seedNotification({
      recipientUserId: "user-other",
      organizationId: orgA.orgId,
      title: "OtherUserSameOrg",
      status: "UNREAD",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await notificationsRouter.request("/mark-read", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ notificationIds: [foreignId] }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.updatedIds).toEqual([]);

    const [after] = await db
      .select()
      .from(notification)
      .where(eq(notification.id, foreignId));
    expect(after?.status).toBe("UNREAD");
    expect(after?.readAt).toBeNull();
  });

  it("REQ-NOTIF-002: POST /mark-read cannot mark a same-user notification in another org (no-op)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    await addMembership({ userId: orgA.userId, organizationId: orgB.orgId });

    const foreignOrgId = await seedNotification({
      recipientUserId: orgA.userId,
      organizationId: orgB.orgId,
      title: "MyUserOtherOrg",
      status: "UNREAD",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await notificationsRouter.request("/mark-read", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ notificationIds: [foreignOrgId] }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.updatedIds).toEqual([]);

    const [after] = await db
      .select()
      .from(notification)
      .where(eq(notification.id, foreignOrgId));
    expect(after?.status).toBe("UNREAD");
    expect(after?.readAt).toBeNull();
  });

  it("REQ-NOTIF-002: DELETE /:id of another user's notification (same org) -> 404, row untouched", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    await seedSecondUser({ userId: "user-other", organizationId: orgA.orgId });

    const foreignId = await seedNotification({
      recipientUserId: "user-other",
      organizationId: orgA.orgId,
      title: "OtherUserSameOrg",
      status: "UNREAD",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await notificationsRouter.request(`/${foreignId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(404);

    const [after] = await db
      .select()
      .from(notification)
      .where(eq(notification.id, foreignId));
    expect(after?.status).toBe("UNREAD");
  });

  it("REQ-NOTIF-002: POST /mark-all-read marks only the principal's own unread (foreign rows untouched)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });
    await seedSecondUser({ userId: "user-other", organizationId: orgA.orgId });
    await addMembership({ userId: orgA.userId, organizationId: orgB.orgId });

    const mineId = await seedNotification({
      recipientUserId: orgA.userId,
      organizationId: orgA.orgId,
      title: "Mine",
      status: "UNREAD",
    });
    const otherUserId = await seedNotification({
      recipientUserId: "user-other",
      organizationId: orgA.orgId,
      title: "OtherUserSameOrg",
      status: "UNREAD",
    });
    const otherOrgId = await seedNotification({
      recipientUserId: orgA.userId,
      organizationId: orgB.orgId,
      title: "MyUserOtherOrg",
      status: "UNREAD",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await notificationsRouter.request("/mark-all-read", {
      method: "POST",
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.count).toBe(1);

    const [mine] = await db
      .select()
      .from(notification)
      .where(eq(notification.id, mineId));
    expect(mine?.status).toBe("READ");

    const [otherUser] = await db
      .select()
      .from(notification)
      .where(eq(notification.id, otherUserId));
    expect(otherUser?.status).toBe("UNREAD");

    const [otherOrg] = await db
      .select()
      .from(notification)
      .where(eq(notification.id, otherOrgId));
    expect(otherOrg?.status).toBe("UNREAD");
  });

  it("happy-path: principal lists, marks own notification read, and it persists", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    const id = await seedNotification({
      recipientUserId: org.userId,
      organizationId: org.orgId,
      title: "Mine",
      status: "UNREAD",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const listRes = await notificationsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.data).toHaveLength(1);
    expect(listBody.data[0].status).toBe("UNREAD");

    const markRes = await notificationsRouter.request("/mark-read", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ notificationIds: [id] }),
    });
    expect(markRes.status).toBe(200);
    const markBody = await markRes.json();
    expect(markBody.updatedIds).toEqual([id]);

    const [after] = await db
      .select()
      .from(notification)
      .where(eq(notification.id, id));
    expect(after?.status).toBe("READ");
    expect(after?.readAt).not.toBeNull();

    const countRes = await notificationsRouter.request("/unread-count", {
      headers: JSON_HEADERS,
    });
    const countBody = await countRes.json();
    expect(countBody.count).toBe(0);
  });

  it("happy-path: PUT /preferences then GET /preferences round-trips per-user", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const defaultsRes = await notificationsRouter.request("/preferences", {
      headers: JSON_HEADERS,
    });
    expect(defaultsRes.status).toBe(200);
    const defaults = await defaultsRes.json();
    expect(defaults.emailEnabled).toBe(true);
    expect(defaults.digestFrequency).toBe("NONE");

    const putRes = await notificationsRouter.request("/preferences", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ emailEnabled: false, digestFrequency: "WEEKLY" }),
    });
    expect(putRes.status).toBe(200);

    const [row] = await db
      .select()
      .from(notificationPreference)
      .where(eq(notificationPreference.userId, org.userId));
    expect(row?.emailEnabled).toBe(false);
    expect(row?.digestFrequency).toBe("WEEKLY");

    const getRes = await notificationsRouter.request("/preferences", {
      headers: JSON_HEADERS,
    });
    const getBody = await getRes.json();
    expect(getBody.emailEnabled).toBe(false);
    expect(getBody.digestFrequency).toBe("WEEKLY");
  });
});
