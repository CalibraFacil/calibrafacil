import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import { organizationApiKey } from "@calibra-facil/db/schema";
import { truncateAll } from "../../test/integration/db";
import { seedOrg } from "../../test/integration/seed";
import { createApiKeySecret } from "../lib/api-keys";
import { createApiApp } from "../app";
import { testMethodEngine } from "../../test/method-engine";

const ENV = {
  NODE_ENV: "test",
  REMOTE_ADDRESS: "203.0.113.50",
};

async function seedKey(orgId: string, userId: string, keyId: string) {
  const { key, keyPrefix, keyHash } = createApiKeySecret();
  await db.insert(organizationApiKey).values({
    id: keyId,
    organizationId: orgId,
    name: keyId,
    keyPrefix,
    keyHash,
    scopes: ["customers:read"],
    createdBy: userId,
  });
  return key;
}

function get(app: ReturnType<typeof createApiApp>, apiKey: string) {
  return app.request(
    "/api/v1/customers",
    { method: "GET", headers: { "x-api-key": apiKey } },
    ENV,
  );
}

describe("request rate limit in the real app", () => {
  beforeEach(async () => {
    await truncateAll();
    vi.stubEnv("API_RATE_LIMIT_PER_MINUTE", "3");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers 429 to a caller that rotates fake API keys from one address", async () => {
    const app = createApiApp({ methodEngine: testMethodEngine });
    const statuses: number[] = [];
    for (let index = 0; index < 5; index += 1) {
      statuses.push((await get(app, `ck_fake_${index}`)).status);
    }
    expect(statuses).toEqual([401, 401, 401, 429, 429]);
  });

  it("gives an accepted API key a counter of its own, apart from the address's", async () => {
    const org = await seedOrg({ orgId: "org-rl" });
    const keyA = await seedKey(org.orgId, org.userId, "key-rl-a");
    const keyB = await seedKey(org.orgId, org.userId, "key-rl-b");
    const app = createApiApp({ methodEngine: testMethodEngine });

    const statuses: number[] = [];
    for (let index = 0; index < 5; index += 1) {
      statuses.push((await get(app, keyA)).status);
    }
    expect(statuses).toEqual([200, 200, 200, 200, 429]);

    expect((await get(app, keyB)).status).toBe(200);
  });
});
