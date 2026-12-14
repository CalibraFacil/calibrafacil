import { beforeEach, describe, expect, it, vi } from "vitest";
import { profileMediaRouter } from "./profile-media";
import { db } from "@calibra-facil/db";
import { user } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";

vi.mock("../../../lib/storage", () => ({
  createR2Client: () => ({}),
  uploadToR2: () => Promise.resolve(),
  deleteFromR2: () => Promise.resolve(),
  generatePresignedUrl: () => Promise.resolve("https://r2.test/signed-avatar"),
  resolveBucketName: () => "media-test",
  resolveReadBucketName: () => Promise.resolve("media-test"),
}));

async function seedUser(params: {
  userId: string;
  image?: string | null;
}): Promise<void> {
  await db.insert(user).values({
    id: params.userId,
    name: `User ${params.userId}`,
    email: `${params.userId}@lab.test`,
    image: params.image ?? null,
  });
}

async function imageOf(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ image: user.image })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row?.image ?? null;
}

function makeAvatarFormData(contentType = "image/png"): FormData {
  const form = new FormData();
  const bytes = Buffer.alloc(64, 1);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const file = new File([bytes], "avatar.png", {
    type: contentType,
  });
  form.append("avatar", file);
  return form;
}

const AVATAR_LEAK_URL = "https://r2.test/USER-B-PRIVATE-AVATAR";

const HOST_HEADER: Record<string, string> = { Host: "localhost:3000" };

describe("profileMediaRouter -- real DB + real requireAuth middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-PM-001: GET /avatar as user-A (no avatar) -> 404; user-B's stored avatar is never read or leaked (user-scoped via eq(user.id, session.user.id))", async () => {
    await seedUser({ userId: "user-pm-001-b", image: AVATAR_LEAK_URL });
    await seedUser({ userId: "user-pm-001-a", image: null });

    loginAs({
      userId: "user-pm-001-a",
      organizationId: "org-pm-001",
    });

    const res = await profileMediaRouter.request("/avatar", {
      method: "GET",
      headers: HOST_HEADER,
    });

    expect(res.status).toBe(404);

    const body = await res.json();
    const raw = JSON.stringify(body);
    expect(raw).not.toContain(AVATAR_LEAK_URL);
    expect(raw).not.toContain("https://r2.test/signed-avatar");
    expect(res.headers.get("location")).toBeNull();

    expect(await imageOf("user-pm-001-b")).toBe(AVATAR_LEAK_URL);
  });

  it("REQ-PM-002: GET /avatar without authentication -> 401 (requireAuth fires before the handler)", async () => {
    logout();
    const res = await profileMediaRouter.request("/avatar", {
      method: "GET",
      headers: HOST_HEADER,
    });
    expect(res.status).toBe(401);
  });

  it("REQ-PM-002b: DELETE /avatar without authentication -> 401", async () => {
    logout();
    const res = await profileMediaRouter.request("/avatar", {
      method: "DELETE",
      headers: HOST_HEADER,
    });
    expect(res.status).toBe(401);
  });

  it("happy-path: GET /avatar -> 302 when the caller's own user.image is set; -> 404 once cleared; DELETE /avatar -> 200", async () => {
    await seedUser({ userId: "user-pm-hp-b", image: AVATAR_LEAK_URL });
    await seedUser({
      userId: "user-pm-hp-a",
      image: "https://r2.test/USER-A-OWN-AVATAR",
    });

    loginAs({ userId: "user-pm-hp-a", organizationId: "org-pm-hp" });

    const served = await profileMediaRouter.request("/avatar", {
      method: "GET",
      headers: HOST_HEADER,
    });
    expect(served.status).toBe(302);
    expect(served.headers.get("location")).toBe(
      "https://r2.test/signed-avatar",
    );

    const deleted = await profileMediaRouter.request("/avatar", {
      method: "DELETE",
      headers: HOST_HEADER,
    });
    expect(deleted.status).toBe(200);
    const deletedBody = await deleted.json();
    expect("success" in deletedBody && deletedBody.success).toBe(true);

    await db
      .update(user)
      .set({ image: null })
      .where(eq(user.id, "user-pm-hp-a"));

    const afterClear = await profileMediaRouter.request("/avatar", {
      method: "GET",
      headers: HOST_HEADER,
    });
    expect(afterClear.status).toBe(404);
    const afterBody = await afterClear.json();
    expect(JSON.stringify(afterBody)).not.toContain(AVATAR_LEAK_URL);

    expect(await imageOf("user-pm-hp-b")).toBe(AVATAR_LEAK_URL);
  });

  it("happy-path: POST /avatar with a valid PNG -> 200 returns the avatar API URL (upload stubbed)", async () => {
    await seedUser({ userId: "user-pm-up-a", image: null });
    loginAs({ userId: "user-pm-up-a", organizationId: "org-pm-up" });

    const res = await profileMediaRouter.request("/avatar", {
      method: "POST",
      headers: HOST_HEADER,
      body: makeAvatarFormData("image/png"),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect("imageUrl" in body && typeof body.imageUrl === "string").toBe(true);
    if ("imageUrl" in body && typeof body.imageUrl === "string") {
      expect(body.imageUrl).toContain("/api/profile-media/avatar");
    }
  });
});
