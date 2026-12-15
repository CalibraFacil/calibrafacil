import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  type S3Client,
} from "@aws-sdk/client-s3";

const SIGNATURE_IMAGES_PREFIX = "signatures/";

export type SignatureImageStore = {
  list(
    bucket: string,
    continuationToken: string | undefined,
  ): Promise<{ keys: string[]; nextToken: string | undefined }>;
  remove(bucket: string, key: string): Promise<void>;
};

export function s3SignatureImageStore(client: S3Client): SignatureImageStore {
  return {
    async list(bucket, continuationToken) {
      const page = await client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: SIGNATURE_IMAGES_PREFIX,
          ContinuationToken: continuationToken,
        }),
      );
      return {
        keys: (page.Contents ?? []).flatMap((object) =>
          object.Key ? [object.Key] : [],
        ),
        nextToken: page.IsTruncated ? page.NextContinuationToken : undefined,
      };
    },
    async remove(bucket, key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
  };
}

export async function purgeSignatureImages(
  store: SignatureImageStore,
  buckets: readonly string[],
  options: { dryRun?: boolean; log?: (line: string) => void } = {},
): Promise<number> {
  let total = 0;
  for (const bucket of new Set(buckets)) {
    let found = 0;
    let token: string | undefined;
    do {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const page = await store.list(bucket, token);
      for (const key of page.keys) {
        if (!key.startsWith(SIGNATURE_IMAGES_PREFIX)) continue;
        found += 1;
        // oxlint-disable-next-line eslint/no-await-in-loop
        if (!options.dryRun) await store.remove(bucket, key);
      }
      token = page.nextToken;
    } while (token);
    if (found > 0) {
      options.log?.(
        `  ${bucket}: ${found} signature image${found === 1 ? "" : "s"} ${options.dryRun ? "to delete" : "deleted"}`,
      );
    }
    total += found;
  }
  return total;
}
