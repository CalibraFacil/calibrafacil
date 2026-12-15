import {
  createR2Client,
  r2EnvFromStorageConfig,
  resolveBucketName,
} from "../lib/storage";
import {
  purgeSignatureImages,
  s3SignatureImageStore,
} from "../lib/signature-images-purge";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const env = r2EnvFromStorageConfig();
  if (!env) {
    throw new Error(
      "the storage configuration does not resolve (set R2_ACCOUNT_ID or R2_ENDPOINT, the access keys and both bucket names)",
    );
  }
  const found = await purgeSignatureImages(
    s3SignatureImageStore(createR2Client(env)),
    [resolveBucketName(env, "media"), resolveBucketName(env, "documents")],
    { dryRun, log: (line) => console.log(line) },
  );
  console.log(
    found === 0
      ? "No signature images left."
      : dryRun
        ? `${found} signature image(s) would be deleted (dry run).`
        : `${found} signature image(s) deleted.`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error("purge-signature-images failed:", error);
    process.exit(1);
  });
