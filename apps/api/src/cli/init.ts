import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  CreateBucketCommand,
  HeadBucketCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { readDatabaseConfig } from "@calibra-facil/config";
import { runDataMigrationsAt } from "@calibra-facil/db/data-migrations";
import { seedAssetTypes } from "@calibra-facil/db/seed-asset-types";
import { resolveS3EndpointConfigFromProcess } from "@calibra-facil/shared/storage-endpoint";

import { ensurePortalServiceUser } from "../domains/customers";
import {
  purgeSignatureImages,
  s3SignatureImageStore,
} from "../lib/signature-images-purge";

const bootstrapScript = fileURLToPath(
  new URL("../../../../packages/db/scripts/bootstrap.mjs", import.meta.url),
);

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function httpStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const metadata: unknown = Reflect.get(error, "$metadata");
  if (typeof metadata !== "object" || metadata === null) return undefined;
  const status: unknown = Reflect.get(metadata, "httpStatusCode");
  return typeof status === "number" ? status : undefined;
}

async function ensureBucket(client: S3Client, bucket: string) {
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
    console.log(`  ${bucket}: exists`);
    return;
  } catch (error) {
    if (httpStatus(error) !== 404) {
      console.warn(
        `  ${bucket}: could not check it (${error instanceof Error ? error.message : String(error)}); make sure it exists`,
      );
      return;
    }
  }
  await client.send(new CreateBucketCommand({ Bucket: bucket }));
  console.log(`  ${bucket}: created`);
}

async function main() {
  console.log("Database schema");
  execFileSync(process.execPath, [bootstrapScript], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: requiredEnv("DATABASE_URL") },
  });

  console.log("Data migrations");
  const applied = await runDataMigrationsAt(
    readDatabaseConfig().ownerUrl || requiredEnv("DATABASE_URL"),
    (line) => console.log(line),
  );
  if (applied.length === 0) console.log("  up to date");

  console.log("Reference data");
  await seedAssetTypes();
  console.log("  asset types and legal-metrology regulations: up to date");

  console.log("Object storage");
  const { endpoint, region, forcePathStyle } =
    resolveS3EndpointConfigFromProcess();
  const s3 = new S3Client({
    endpoint,
    region,
    forcePathStyle,
    credentials: {
      accessKeyId: requiredEnv("R2_ACCESS_KEY_ID"),
      secretAccessKey: requiredEnv("R2_SECRET_ACCESS_KEY"),
    },
  });
  for (const bucket of [
    requiredEnv("R2_BUCKET_NAME"),
    requiredEnv("R2_MEDIA_BUCKET_NAME"),
  ]) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    await ensureBucket(s3, bucket);
  }
  try {
    const removed = await purgeSignatureImages(
      s3SignatureImageStore(s3),
      [requiredEnv("R2_MEDIA_BUCKET_NAME"), requiredEnv("R2_BUCKET_NAME")],
      { log: (line) => console.log(line) },
    );
    if (removed === 0) console.log("  signature images: none left");
  } catch (error) {
    console.warn(
      `  signature images: could not delete them (${error instanceof Error ? error.message : String(error)}); run purge-signature-images`,
    );
  }

  console.log("Portal service account");
  const service = await ensurePortalServiceUser();
  console.log(`  ${service.id}: ${service.created ? "created" : "exists"}`);

  console.log("Ready.");
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error("init failed:", error);
    process.exit(1);
  });
