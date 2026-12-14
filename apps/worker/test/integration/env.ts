import type { Env, ObjectBucket } from "@calibra-facil/jobs-core";

export const TEST_INTEGRATIONS_MASTER_KEY = Buffer.alloc(32, 7).toString(
  "base64",
);

export function createFakeBucket(): ObjectBucket {
  const store = new Map<string, { body: Uint8Array; contentType?: string }>();
  return {
    async get(key) {
      const entry = store.get(key);
      if (!entry) return null;
      const buf = entry.body;
      return {
        async arrayBuffer() {
          const out = new ArrayBuffer(buf.byteLength);
          new Uint8Array(out).set(buf);
          return out;
        },
        contentType: entry.contentType,
      };
    },
    async put(key, body, options) {
      const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
      store.set(key, {
        body: bytes,
        contentType: options?.contentType,
      });
    },
  };
}

export function applicationRoleUrl(ownerUrl: string): string {
  const url = new URL(ownerUrl);
  url.searchParams.set("options", "-c role=calibra_app");
  return url.toString();
}

export function makeTestEnv(overrides: Partial<Env> = {}): Env {
  const ownerUrl = process.env.DATABASE_URL;
  if (!ownerUrl) {
    throw new Error(
      "[worker-int] makeTestEnv called before setup.ts set DATABASE_URL",
    );
  }
  const asOwner = process.env.CALIBRA_WORKER_DB_ROLE === "owner";
  return {
    CERTIFICATES_BUCKET: createFakeBucket(),
    MEDIA_BUCKET: createFakeBucket(),
    DATABASE_URL: asOwner ? ownerUrl : applicationRoleUrl(ownerUrl),
    DATABASE_OWNER_URL: ownerUrl,
    DATABASE_RLS_MODE: asOwner ? "shadow" : "enforced",
    INTEGRATIONS_MASTER_KEY: TEST_INTEGRATIONS_MASTER_KEY,
    ...overrides,
  };
}
