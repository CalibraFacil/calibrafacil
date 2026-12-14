import { beforeEach, describe, expect, it } from "vitest";
import { Hono } from "hono";
import { sessionsRouter } from "./sessions";
import { applyValidationErrorShape } from "../../../server/validation-error-shape";
import type { Env } from "../../../server/env";
import { db } from "@calibra-facil/db";
import { session as sessionTable } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedSession(params: {
  id: string;
  userId: string;
}): Promise<string> {
  const now = new Date("2026-01-01T00:00:00.000Z");
  await db.insert(sessionTable).values({
    id: params.id,
    userId: params.userId,
    token: `token-${params.id}`,
    expiresAt: new Date("2099-01-01T00:00:00.000Z"),
    createdAt: now,
    updatedAt: now,
  });
  return params.id;
}

async function sessionExists(id: string): Promise<boolean> {
  const rows = await db
    .select({ id: sessionTable.id })
    .from(sessionTable)
    .where(eq(sessionTable.id, id))
    .limit(1);
  return rows.length === 1;
}

describe("sessionsRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-SESS-001: POST /revoke of ANOTHER user's session -> 404 and that session survives (userId scope)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", userId: "user-a" });
    const orgB = await seedOrg({ orgId: "org-b", userId: "user-b" });

    await seedSession({ id: "sess-a", userId: orgA.userId });
    const victimSessionId = await seedSession({
      id: "sess-b",
      userId: orgB.userId,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await sessionsRouter.request("/revoke", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ sessionId: victimSessionId }),
    });

    expect(res.status).toBe(404);
    const body: unknown = await res.json();
    expect(body).toEqual({
      error: "Session not found",
      code: "session_not_found",
    });
    expect(await sessionExists(victimSessionId)).toBe(true);
  });

  it("REQ-SESS-001: happy-path revoke of OWN session -> { status: true } and row deleted", async () => {
    const orgA = await seedOrg({ orgId: "org-a", userId: "user-a" });
    const ownSessionId = await seedSession({
      id: "sess-a",
      userId: orgA.userId,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await sessionsRouter.request("/revoke", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ sessionId: ownSessionId }),
    });

    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(body).toEqual({ status: true });
    expect(await sessionExists(ownSessionId)).toBe(false);
  });

  it("REQ-SESS-002: POST /revoke unauthenticated -> 401 and no session deleted", async () => {
    const orgA = await seedOrg({ orgId: "org-a", userId: "user-a" });
    const ownSessionId = await seedSession({
      id: "sess-a",
      userId: orgA.userId,
    });

    logout();
    const res = await sessionsRouter.request("/revoke", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ sessionId: ownSessionId }),
    });

    expect(res.status).toBe(401);
    expect(await sessionExists(ownSessionId)).toBe(true);
  });

  it("missing sessionId -> 400 (input validation, authenticated)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", userId: "user-a" });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const app = new Hono<{ Bindings: Env }>();
    applyValidationErrorShape(app);
    app.route("/", sessionsRouter);
    const res = await app.request("/revoke", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(400);
    const body: unknown = await res.json();
    expect(body).toMatchObject({
      error: "Dados inválidos",
      code: "invalid_request",
      details: { issues: [{ path: "sessionId" }] },
    });
  });
});
