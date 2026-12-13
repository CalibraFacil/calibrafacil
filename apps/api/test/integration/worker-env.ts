import type { Env, ObjectBucket } from "@calibra-facil/jobs-core";
import { NFSE_MASTER_KEY } from "./nfse-fixtures";

/**
 * The environment of a queue handler (packages/jobs-core) run from an API
 * spec, the way the worker would run the job the API queued: its own
 * connection to the spec's database as `calibra_app` (row-level security
 * enforced), the owner as the system path, and the spec's in-memory object
 * store as the documents bucket.
 */
export function workerEnvForSpecs(
  memory: { objects: Map<string, Uint8Array> } | null,
): Env {
  const ownerUrl = process.env.DATABASE_URL;
  if (!ownerUrl || !memory) {
    throw new Error("workerEnvForSpecs: no database or object store");
  }
  const appUrl = new URL(ownerUrl);
  appUrl.searchParams.set("options", "-c role=calibra_app");

  const bucket: ObjectBucket = {
    async get(key) {
      const body = memory.objects.get(key);
      if (!body) return null;
      return {
        async arrayBuffer() {
          const copy = new ArrayBuffer(body.byteLength);
          new Uint8Array(copy).set(body);
          return copy;
        },
      };
    },
    async put(key, body) {
      memory.objects.set(
        key,
        body instanceof Uint8Array ? body : new Uint8Array(body),
      );
    },
  };

  return {
    DATABASE_URL: appUrl.toString(),
    DATABASE_OWNER_URL: ownerUrl,
    DATABASE_RLS_MODE: "enforced",
    CERTIFICATES_BUCKET: bucket,
    MEDIA_BUCKET: bucket,
    SIGNING_MASTER_KEY: NFSE_MASTER_KEY,
  };
}
